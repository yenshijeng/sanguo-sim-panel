# -*- coding: utf-8 -*-
"""用本機 ComfyUI（Z-Image Turbo）畫演義名人頭像。
用法：python tools/portraits.py 輸出資料夾 名字[:種子,種子] ...
STYLE 與取樣參數和最早九張（art/portraits）完全相同，改了畫風就會對不齊。
種子固定由名字推算，重跑會得到同一張；想換一張就自己指定種子。"""
import json, os, sys, time, urllib.parse, urllib.request, zlib

HOST = "http://127.0.0.1:8188"
STYLE = (
    "Square bust portrait, head and shoulders, realistic Chinese ink wash painting on pale aged rice paper, "
    "fine realistic face rendered with soft ink gradations and light color washes, clothing and background in loose ink brushwork with bleeding wet ink, "
    "plain pale paper background with soft grey ink mist, muted sepia, ochre and ink tones. "
    "Late Eastern Han dynasty China, year 184 AD, historically grounded Han clothing and headwear. "
    "Original character design, an ordinary believable human face, dignified and painterly."
)
CHARS = {
    # ── 第一批 ──
    "hejin": "A big heavyset man in his mid forties, broad fleshy ruddy face, thick neck, coarse features of a former butcher, full short black beard, "
             "wearing a costly wine-red brocade Han robe with a wide black V-shaped crossed collar over a white inner collar, and a tall black military cap, proud blustering yet slightly vulgar expression.",
    # 宦官：提示詞一提到鬍子（就算寫「沒有」）模型就會畫出來，所以只寫「像老婦人的臉」
    "zhangrang": "A sixty-year-old grandmotherly face, like an old noblewoman, soft smooth plump powdered cheeks and chin, fine wrinkles, thin rouged lips, narrow half-closed cunning eyes, "
                 "dressed as a Han palace attendant in a luxurious purple silk brocade Han robe with a wide black V-shaped crossed collar over a white inner collar, "
                 "a jade pendant and a black gauze court cap covering the hair, soft insincere ingratiating smile.",
    "yuanshao": "A handsome stately aristocrat about thirty-five, tall with broad shoulders, full oval face, well groomed medium black beard and mustache, "
                "wearing an elegant deep blue silk Han robe with a wide patterned V-shaped crossed collar over a white inner collar, and a high nobleman's cap with a jade hairpin, confident haughty generous bearing, chin slightly raised.",
    "yuanshu": "A vain young nobleman about thirty, narrow face, high cheekbones, thin neat mustache only and no beard, arched eyebrows, "
               "wearing a showy orange-gold brocade robe with fur-trimmed collar and a small ornate gilded crown on his topknot, disdainful sideways look, arrogant smirk.",
    "zhujun": "A military commander in his mid forties, medium build, square tanned face, short trimmed black beard, piercing sharp eyes, "
              "wearing dark iron lamellar armor with a dark blue scarf at the neck and an iron helmet with a small plume, brisk resolute no-nonsense expression.",
    "dongzhuo": "A hugely fat powerful warlord about fifty, massive thick neck, double chin, broad coarse face, bushy eyebrows, thick wild greying beard, "
                "wearing heavy lamellar armor with a brown wolf fur collar over his shoulders, brutal domineering cold stare with a cruel half smile.",
    "wangyun": "A dignified upright civil official aged forty-seven, lean refined face, long neatly combed beard with a few grey hairs, worried furrow between the brows, "
               "wearing a dark green-grey official robe with wide sleeves, a seal ribbon and a black official cap, solemn incorruptible expression.",
    "lvbu": "A tall extremely handsome muscular warrior in his mid twenties, clean-shaven chiseled face, sharp sword-like eyebrows, bright fierce eyes, broad powerful shoulders, "
            "hair tied in a high topknot with a plain bronze hair crown, wearing lamellar armor over a dark crimson robe, cold proud fearless expression.",
    "gongsunzan": "A handsome frontier cavalry commander about thirty-two, bright fair face, trimmed black mustache and short goatee, vigorous clear eyes, "
                  "wearing pale silver-grey armor with a white cloak and white fur collar and a white cloth headband, bold spirited expression.",
    "xushao": "A refined middle-aged scholar about thirty-five, slender face, wispy mustache and small pointed beard, keen appraising eyes with one eyebrow slightly raised, "
              "wearing a light blue-grey scholar robe and a soft cloth scholar headwrap, holding a writing brush, calm critical judging expression.",
    # ── 第二批 ──
    "xunyu": "An elegant young scholar of twenty-one painted in traditional ink style, fair long oval face with a faint thin mustache, gentle intelligent narrow eyes, graceful slim build, "
             "wearing an immaculate pale celadon green silk Han robe with a wide dark green V-shaped crossed collar over a white inner collar, and a tall black jinxian scholar cap, serene noble composed expression.",
    "huatuo": "A vigorous ageless physician, kind rosy healthy face, long black beard and bright clear eyes, "
              "wearing a plain brown hemp robe and a simple cloth headwrap, the wooden frame of a medicine box and bundles of dried herbs on his back, warm compassionate smile.",
    "jiaxu": "An unremarkable plain man of thirty-seven, flat ordinary face, slightly hooded deep dark unreadable eyes, short sparse beard, "
             "wearing an inconspicuous dark grey-brown Han robe with a wide V-shaped crossed collar over a white inner collar, and a low plain brown cloth headwrap, guarded quiet expression that gives nothing away.",
    "dianwei": "A gigantic ferocious strongman in his late twenties, human face with heavy brow ridges, broken nose, a scar on the cheek, short rough stubble beard, "
               "enormous broad shoulders, hair in a rough messy topknot, fully clothed in a thick long-sleeved dark brown hemp Han robe with a wide V-shaped crossed collar over a white inner collar closed up to the neck, with heavy leather armor strapped over the robe, grim fearless loyal look.",
    "xuchu": "A huge round-bellied powerful young countryman in his mid twenties, big round honest face, thick lips, small steady eyes, short black beard along the jaw, "
             "wearing a coarse ochre hemp Han jacket with a wide V-shaped crossed collar over a white inner collar, a rope belt and a plain brown headcloth, simple stolid stubborn expression.",
    "xiahoudun": "A tall strong young man in his mid twenties with both eyes healthy and open, angular hard face, thick straight eyebrows, short black mustache, "
                 "wearing a dark blue-black martial robe with leather shoulder guards and a black cloth headband, fiery upright determined expression.",
    "mayuanyi": "A shrewd charismatic secret missionary about thirty-five, thin sunburnt face, short beard, alert wary eyes glancing aside, "
                "disguised as a travelling merchant in a dull grey-brown robe and a wide bamboo hat hanging behind his neck, a small strip of yellow cloth at his collar, tense careful expression.",
    "zhangliang": "A strong fierce rebel general about forty, broad bony face, bristling black beard, burning angry eyes, "
                  "wearing a bright yellow cloth turban and rough iron lamellar armor over an ochre yellow robe, shouting defiant expression.",
    "zhangbao": "A sinister rebel sorcerer general in his mid forties, long narrow face, long thin black beard, dark circles under the eyes, loose long hair falling below a yellow turban, "
                "wearing a black and yellow Taoist robe, one hand raised with two fingers pointing upward in a ritual gesture, wisps of grey smoke around him, eerie mystical expression.",
    "liuyan": "A dignified imperial clansman and governor about fifty, calm plump well-kept face, long grey-streaked beard, shrewd ambitious eyes under a polite expression, "
              "wearing a fine dark red and black official robe with seal ribbon and a tall black governor's cap.",
}

# 面板採用的那一張（art/portraits/名字_01.png）的種子
PICKED = {
    "hejin": 1032484210, "zhangrang": 11, "yuanshao": 2076722201, "yuanshu": 824158190, "zhujun": 752896348, "dongzhuo": 357422490,
    "wangyun": 423085688, "lvbu": 91771244, "gongsunzan": 995206698, "xushao": 977477452, "xunyu": 1691230166, "huatuo": 1180542187,
    "jiaxu": 1332276510, "dianwei": 387067127, "xuchu": 188747340, "xiahoudun": 1334523700, "mayuanyi": 873563700, "zhangliang": 620231441,
    "zhangbao": 1596361984, "liuyan": 976339152,
}


def wf(prompt, seed, prefix):
    return {
        "1": {"class_type": "UNETLoader", "inputs": {"unet_name": "z_image_turbo_bf16.safetensors", "weight_dtype": "default"}},
        "2": {"class_type": "CLIPLoader", "inputs": {"clip_name": "qwen_3_4b.safetensors", "type": "lumina2"}},
        "3": {"class_type": "VAELoader", "inputs": {"vae_name": "ae.safetensors"}},
        "4": {"class_type": "ModelSamplingAuraFlow", "inputs": {"model": ["1", 0], "shift": 3.0}},
        "5": {"class_type": "CLIPTextEncode", "inputs": {"clip": ["2", 0], "text": prompt}},
        "6": {"class_type": "ConditioningZeroOut", "inputs": {"conditioning": ["5", 0]}},
        "7": {"class_type": "EmptySD3LatentImage", "inputs": {"width": 1024, "height": 1024, "batch_size": 1}},
        "8": {"class_type": "KSampler", "inputs": {"model": ["4", 0], "positive": ["5", 0], "negative": ["6", 0], "latent_image": ["7", 0],
              "seed": seed, "steps": 9, "cfg": 1.0, "sampler_name": "res_multistep", "scheduler": "simple", "denoise": 1.0}},
        "9": {"class_type": "VAEDecode", "inputs": {"samples": ["8", 0], "vae": ["3", 0]}},
        "10": {"class_type": "SaveImage", "inputs": {"images": ["9", 0], "filename_prefix": prefix}},
    }


def main():
    out = sys.argv[1]
    os.makedirs(out, exist_ok=True)
    jobs = []
    for arg in sys.argv[2:]:
        name, _, sd = arg.partition(":")
        seeds = [int(x) for x in sd.split(",")] if sd else [zlib.crc32((name + str(i)).encode()) & 0x7FFFFFFF for i in (1, 2)]
        for seed in seeds:
            body = json.dumps({"prompt": wf(CHARS[name] + " " + STYLE, seed, "sanguo_portrait_" + name)}).encode()
            req = urllib.request.Request(HOST + "/prompt", data=body, headers={"Content-Type": "application/json"})
            jobs.append((json.load(urllib.request.urlopen(req))["prompt_id"], "%s_%d.png" % (name, seed)))
    for pid, fname in jobs:
        while True:
            h = json.load(urllib.request.urlopen(HOST + "/history/" + pid)).get(pid)
            if h and h.get("status", {}).get("status_str") == "error":
                print("ERROR", fname, json.dumps(h["status"])[:500], flush=True)
                break
            if h and h.get("outputs"):
                im = h["outputs"]["10"]["images"][0]
                q = urllib.parse.urlencode({k: im[k] for k in ("filename", "subfolder", "type")})
                with open(os.path.join(out, fname), "wb") as f:
                    f.write(urllib.request.urlopen(HOST + "/view?" + q).read())
                print("saved", fname, flush=True)
                break
            time.sleep(2)


if __name__ == "__main__":
    main()
