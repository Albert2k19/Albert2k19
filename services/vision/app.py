"""
Layanan vision Moodis di Modal (GPU serverless).

Endpoint (POST JSON, header `Authorization: Bearer <VISION_TOKEN>`):
  /segment      {image_b64, label}     -> {image_b64}  PNG transparan berisi satu item (SAM 3, prompt teks)
  /matte        {image_b64}            -> {image_b64}  PNG tanpa latar (BiRefNet)
  /embed_image  {image_b64}            -> {embedding}  768 dimensi, ternormalisasi (SigLIP2)
  /embed_text   {text}                 -> {embedding}  768 dimensi (SigLIP2, ruang yang sama)
  /collage      {images_b64: [...]}    -> {image_b64}  kolase referensi untuk try-on

Deploy:  modal deploy services/vision/app.py
Secret:  modal secret create moodis-vision VISION_TOKEN=<token-acak-panjang>
URL hasil deploy diisi ke MODAL_VISION_URL (wrangler.jsonc) dan token yang sama ke secret MODAL_TOKEN.
"""

import base64
import io
import os

import modal

image = (
    modal.Image.debian_slim(python_version="3.12")
    .pip_install(
        "torch==2.8.0",
        "torchvision==0.23.0",
        "transformers>=4.57.0",
        "timm",
        "kornia",
        "einops",
        "pillow",
        "fastapi[standard]",
        "sentencepiece",
        "protobuf",
    )
)

app = modal.App("moodis-vision", image=image)

SIGLIP_ID = "google/siglip2-base-patch16-224"  # proyeksi 768 dimensi = EMBEDDING_DIM di API
BIREFNET_ID = "ZhengPeng7/BiRefNet"
SAM3_ID = "facebook/sam3"


def _decode(b64: str):
    from PIL import Image

    return Image.open(io.BytesIO(base64.b64decode(b64))).convert("RGB")


def _encode(img) -> str:
    buf = io.BytesIO()
    img.save(buf, format="PNG")
    return base64.b64encode(buf.getvalue()).decode()


def _crop_to_alpha(img):
    bbox = img.getchannel("A").getbbox()
    return img.crop(bbox) if bbox else img


@app.cls(gpu="L4", scaledown_window=120, secrets=[modal.Secret.from_name("moodis-vision")])
class Vision:
    @modal.enter()
    def load(self):
        import torch
        from transformers import AutoModel, AutoModelForImageSegmentation, AutoProcessor

        self.torch = torch
        self.device = "cuda"
        self.siglip = AutoModel.from_pretrained(SIGLIP_ID).to(self.device).eval()
        self.siglip_proc = AutoProcessor.from_pretrained(SIGLIP_ID)
        self.birefnet = AutoModelForImageSegmentation.from_pretrained(BIREFNET_ID, trust_remote_code=True).to(self.device).eval()
        try:
            from transformers import Sam3Model, Sam3Processor

            self.sam = Sam3Model.from_pretrained(SAM3_ID).to(self.device).eval()
            self.sam_proc = Sam3Processor.from_pretrained(SAM3_ID)
        except Exception as e:  # model berlisensi gated / versi transformers belum mendukung
            print("SAM 3 tidak tersedia, segment memakai matting saja:", e)
            self.sam = None

    # ---------- helpers ----------
    def _matte(self, img):
        from torchvision import transforms

        tf = transforms.Compose(
            [
                transforms.Resize((1024, 1024)),
                transforms.ToTensor(),
                transforms.Normalize([0.485, 0.456, 0.406], [0.229, 0.224, 0.225]),
            ]
        )
        with self.torch.no_grad():
            pred = self.birefnet(tf(img).unsqueeze(0).to(self.device))[-1].sigmoid().cpu()[0].squeeze()
        mask = transforms.ToPILImage()(pred).resize(img.size)
        out = img.copy()
        out.putalpha(mask)
        return _crop_to_alpha(out)

    def _segment(self, img, label: str):
        if self.sam is None:
            return self._matte(img)
        from PIL import Image

        inputs = self.sam_proc(images=img, text=label, return_tensors="pt").to(self.device)
        with self.torch.no_grad():
            outputs = self.sam(**inputs)
        results = self.sam_proc.post_process_instance_segmentation(
            outputs, threshold=0.4, mask_threshold=0.5, target_sizes=[img.size[::-1]]
        )[0]
        if len(results["scores"]) == 0:
            return self._matte(img)
        best = int(results["scores"].argmax())
        mask = results["masks"][best].cpu().numpy().astype("uint8") * 255
        out = img.copy()
        out.putalpha(Image.fromarray(mask))
        return _crop_to_alpha(out)

    def _norm(self, t):
        return (t / t.norm(dim=-1, keepdim=True))[0].float().cpu().tolist()

    # ---------- web ----------
    @modal.asgi_app()
    def web(self):
        from fastapi import FastAPI, Header, HTTPException
        from PIL import Image

        api = FastAPI()
        token = os.environ["VISION_TOKEN"]

        def auth(authorization: str | None):
            if authorization != f"Bearer {token}":
                raise HTTPException(status_code=401, detail="unauthorized")

        @api.post("/segment")
        def segment(body: dict, authorization: str | None = Header(None)):
            auth(authorization)
            return {"image_b64": _encode(self._segment(_decode(body["image_b64"]), str(body.get("label", "clothing"))))}

        @api.post("/matte")
        def matte(body: dict, authorization: str | None = Header(None)):
            auth(authorization)
            return {"image_b64": _encode(self._matte(_decode(body["image_b64"])))}

        @api.post("/embed_image")
        def embed_image(body: dict, authorization: str | None = Header(None)):
            auth(authorization)
            inputs = self.siglip_proc(images=_decode(body["image_b64"]), return_tensors="pt").to(self.device)
            with self.torch.no_grad():
                feats = self.siglip.get_image_features(**inputs)
            return {"embedding": self._norm(feats)}

        @api.post("/embed_text")
        def embed_text(body: dict, authorization: str | None = Header(None)):
            auth(authorization)
            inputs = self.siglip_proc(
                text=[str(body["text"])[:500]], padding="max_length", max_length=64, truncation=True, return_tensors="pt"
            ).to(self.device)
            with self.torch.no_grad():
                feats = self.siglip.get_text_features(**inputs)
            return {"embedding": self._norm(feats)}

        @api.post("/collage")
        def collage(body: dict, authorization: str | None = Header(None)):
            auth(authorization)
            imgs = [Image.open(io.BytesIO(base64.b64decode(b))).convert("RGBA") for b in body["images_b64"][:8]]
            cols = 2 if len(imgs) > 1 else 1
            rows = (len(imgs) + cols - 1) // cols
            cell = 512
            canvas = Image.new("RGB", (cols * cell, rows * cell), "white")
            for i, im in enumerate(imgs):
                im.thumbnail((cell - 32, cell - 32))
                x = (i % cols) * cell + (cell - im.width) // 2
                y = (i // cols) * cell + (cell - im.height) // 2
                canvas.paste(im, (x, y), im)
            return {"image_b64": _encode(canvas)}

        return api
