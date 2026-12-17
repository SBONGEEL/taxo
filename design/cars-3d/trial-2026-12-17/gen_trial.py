"""تجربةُ التوليد المحلّيّ (أمرُ المالك ١٧/١٢ «أولاً»): Stable Diffusion 1.5 (CreativeML OpenRAIL-M، تجاريٌّ بشروطها)
img2img من سيارةٍ معتمدة إلى ثلاث سياراتٍ جديدة بالأسلوب نفسِه — للحكم: أتطابق الجودةُ الستَّ المعتمدة أم لا.

python gen_trial.py <مجلّد processed> <مجلّد الخرج>
"""

import sys
from pathlib import Path

import torch
from diffusers import StableDiffusionImg2ImgPipeline
from PIL import Image

MODEL = "D:/taxo-tools/models/sd15"
SRC, OUT = Path(sys.argv[1]), Path(sys.argv[2])
OUT.mkdir(parents=True, exist_ok=True)

STYLE = (
    "studio product render of a stylized toy-like taxi car, three-quarter top view, glossy orange paint with dark accents, "
    "small black letter T badge on the door, clean white background, soft shadow, smooth plastic materials, high detail, "
    "octane render, centered, isolated"
)
NEG = "text, watermark, logo, people, road, background scene, blurry, deformed wheels, extra wheels, low quality, jpeg artifacts"

TRIALS = [
    ("rare-nasim", "tx-rare-barq-store.png", "compact rounded hatchback, short hood, " + STYLE),
    ("excellent-jabal", "tx-excellent-layl-store.png", "boxy rugged SUV with roof rails, big wheels, " + STYLE),
    ("golden-najm", "tx-golden-saqr-store.png", "low sleek sports coupe with gold trim, " + STYLE),
]


def load(name: str) -> Image.Image:
    rgba = Image.open(SRC / name).convert("RGBA")
    white = Image.new("RGBA", rgba.size, (255, 255, 255, 255))
    white.alpha_composite(rgba)
    return white.convert("RGB").resize((768, 480), Image.LANCZOS)


def main() -> None:
    pipe = StableDiffusionImg2ImgPipeline.from_pretrained(MODEL, torch_dtype=torch.float16, variant="fp16", safety_checker=None,
                                                          requires_safety_checker=False)
    pipe = pipe.to("cuda")
    pipe.enable_attention_slicing()
    for key, source, prompt in TRIALS:
        init = load(source)
        for strength in (0.45, 0.6):
            gen = torch.Generator("cuda").manual_seed(1712)
            image = pipe(prompt=prompt, negative_prompt=NEG, image=init, strength=strength, guidance_scale=7.5,
                         num_inference_steps=40, generator=gen).images[0]
            path = OUT / f"{key}-s{int(strength * 100)}.png"
            image.save(path)
            print("ok", path)


if __name__ == "__main__":
    main()
