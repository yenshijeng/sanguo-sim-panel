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
    # ── 第三批：184 年未成年，少年（_child）與成年各一 ──
    "zhaoyun_child": "A tall lanky teenage youth of sixteen from the north, almost grown, lean longish face with a firm jaw line, smooth cheeks, broadening shoulders, clear steady narrow eyes, thick straight eyebrows, healthy lightly tanned skin, hair tied in a simple topknot with a white cloth strip, "
                     "wearing a plain off-white coarse hemp Han robe with a wide V-shaped crossed collar over a white inner collar, a long spear resting on his shoulder, earnest modest expression.",
    "zhaoyun": "A tall handsome heroic general about twenty-seven, broad forehead, strong square jaw, smooth cheeks, thick straight eyebrows, large clear honest eyes, "
               "hair in a topknot with a small silver hair crown, wearing bright silver-white lamellar armor over a white Han robe with a pale blue scarf, calm brave loyal expression.",
    "guojia_child": "A slim teenage student of fifteen, lean longish pale face with high cheekbones, smooth cheeks, slender neck, lively clever mischievous eyes, hair in a simple topknot with a loose strand on the forehead, "
                    "wearing a plain grey-blue hemp Han robe with a wide V-shaped crossed collar over a white inner collar, holding a rolled bamboo slip scroll against his shoulder, amused knowing little smile.",
    "guojia": "A brilliant unconventional strategist about twenty-eight, slim pale slightly sickly handsome face, smooth cheeks, brilliant half-lidded eyes, loose strands of hair falling from a casual low topknot, "
              "wearing a relaxed ink-blue Han robe with a wide V-shaped crossed collar over a white inner collar and a light grey outer cloak, holding a small wine cup, lazy confident amused smile.",
    "sunce_child": "An energetic twelve-year-old boy of a warrior family, round sun-browned youthful face, smooth cheeks, big bright fearless eyes, strong eyebrows, hair tied up in a high topknot with a red cloth band, "
                   "wearing a short dark red hemp Han jacket with a wide V-shaped crossed collar over a white inner collar, broad playful grin, full of life.",
    "sunce": "A dashing handsome young conqueror about twenty-two, bright fearless eyes, strong eyebrows, smooth cheeks, sun-browned skin, athletic broad shoulders, hair in a high topknot with a red ribbon and a golden hair crown, "
             "wearing gleaming lamellar armor with a tiger-fur collar over a scarlet Han robe, radiant bold confident smile.",
    "zhouyu_child": "A graceful twelve-year-old boy of a noble family, fair delicate youthful face, smooth cheeks, calm bright intelligent eyes, hair neatly gathered in a topknot with a pale blue silk ribbon, "
                    "wearing a neat light blue silk Han robe with a wide V-shaped crossed collar over a white inner collar, gentle polite composed expression.",
    "zhouyu": "A strikingly handsome refined commander about twenty-five, fair elegant face, smooth cheeks, long bright eyes, hair in a topknot with a silver hair crown and blue silk ribbon, "
              "wearing a light lamellar breastplate over an elegant azure blue silk Han robe with a wide V-shaped crossed collar over a white inner collar, graceful self-assured expression.",
    "zhugeliang_child": "A quiet eight-year-old boy, round innocent childlike face, large thoughtful bright eyes, hair in two small childish buns, "
                        "wearing a plain undyed cotton Han robe with a wide V-shaped crossed collar over a white inner collar, holding a single long white crane feather in his hand, curious serene expression, a wholesome children's portrait.",
    "diaochan_teen": "A studious sixteen-year-old student, tall for her age, longish oval face, natural bare face, gentle bright intelligent eyes, black hair parted in the middle and gathered into one simple low bun with a dark cloth ribbon and a plain wooden hairpin, "
                     "fully clothed in a plain modest undyed grey-white hemp Han robe with a high-closed V-shaped crossed collar over a white inner collar, long loose sleeves, holding a closed blank rolled bamboo slip scroll in front of her, quiet thoughtful expression, a wholesome dignified portrait of a student.",
    "sunce_teen": "A lively teenage youth of fourteen from a warrior family, soft youthful face with a slightly rounded chin, smooth cheeks, lightly tanned skin, slender neck and slim shoulders, big bright fearless eyes, strong eyebrows, hair in a high topknot with a red cloth band, "
                  "wearing a dark red hemp Han robe with a wide V-shaped crossed collar over a white inner collar, leather bracers on his forearms, bold cheeky closed-mouth smile.",
    "zhouyu_teen": "A graceful tall teenage youth of sixteen from a noble family, almost grown, fair elegant longish face, smooth cheeks, slender neck, long bright intelligent eyes, hair neatly gathered in a topknot with a pale blue silk ribbon, "
                   "wearing a light blue silk Han robe with a wide V-shaped crossed collar over a white inner collar, gentle composed self-assured expression.",
    "zhugeliang_teen": "A tall slender teenage youth of fifteen, studious, fair jade-like oval face, smooth cheeks, slender neck, deep calm thoughtful eyes, hair in a simple topknot tied with a blue-grey cloth strip, "
                       "wearing a plain undyed pale grey hemp Han robe with a wide V-shaped crossed collar over a white inner collar, holding a single long white crane feather in his hand, quiet serene expression.",
    "zhugeliang": "A tall serene scholar-recluse about twenty-seven, fair jade-like oval face, thin neat mustache and a small short beard, deep calm far-seeing eyes, "
                  "wearing a blue-grey silk ribbon headscarf and a loose white and pale grey crane-cloak Han robe with a wide V-shaped crossed collar over a white inner collar, holding a white crane feather fan, tranquil wise expression.",
    # ── 第四批：朝廷、州牧、謀士武將；孫權、劉協、張遼 184 年未成年 ──
    "yangbiao": "A dignified upright high minister about fifty, long lean noble face, long neatly combed greying beard, steady principled eyes, faint lines of worry, "
                "wearing a black silk court robe with wide sleeves and a wide dark red V-shaped crossed collar over a white inner collar, a purple seal ribbon and a tall black three-ridged jinxian court cap, grave unbending expression.",
    "liubiao": "A tall imposing handsome scholar-governor about forty-eight, broad dignified face, long well kept black beard, gentle cultured eyes with a hint of hesitation, "
               "wearing a fine dark teal silk Han robe with a wide black V-shaped crossed collar over a white inner collar and a tall black jinxian scholar cap, courteous refined composed expression.",
    "taoqian": "A stubborn veteran governor about sixty, weathered square face, thick grey-white beard, heavy brows, tired but hard eyes, "
               "wearing a dark brown official robe with a wide black V-shaped crossed collar over a white inner collar, a light leather shoulder guard and a black official cap, stern proud weary expression.",
    "liuyu": "A kindly frugal imperial clansman about fifty-five, gentle benevolent long face, neat grey beard, warm calm eyes, "
             "wearing a plain old faded dark blue cotton Han robe with a visible neat patch on the shoulder, a wide V-shaped crossed collar over a white inner collar, and a simple black official cap, humble serene compassionate expression.",
    "mateng": "A very tall big-framed frontier warlord about thirty-five of mixed Han and Qiang descent, strong distinctive face with a high bold nose, deep-set eyes, thick black beard, "
              "wearing lamellar armor over a dark red Han robe with a thick brown fur collar and a black cloth headband, honest kindly yet commanding expression.",
    "chengong": "A sharp upright strategist about thirty-five, lean angular face, short neat black beard, intense keen eyes, firmly set mouth, "
                "wearing a dark slate grey Han robe with a wide black V-shaped crossed collar over a white inner collar and a plain black scholar cap, proud resolute unbending expression.",
    "caiyong": "A great elderly scholar and musician about fifty-five, gentle refined thin face, long thin grey beard, soft sorrowful wise eyes, "
               "wearing a loose pale ochre silk scholar robe with a wide dark brown V-shaped crossed collar over a white inner collar and a soft black scholar cap, a guqin zither just visible at the bottom, melancholy cultured expression.",
    "lijue": "A coarse brutal frontier general about thirty-five from Liang province, hard weather-beaten face, a scar across the eyebrow, rough short black beard, suspicious greedy eyes, "
             "wearing battered iron lamellar armor with a shaggy grey wolf fur collar over a dark brown robe and a red cloth headband, menacing sneer.",
    "chengpu": "A steady veteran general about forty from the south, broad dignified face, full neat black beard with a little grey, calm wise experienced eyes, "
               "wearing dark iron lamellar armor over a deep red Han robe with a red scarf and an iron helmet held under the arm, composed reliable elder-brother expression.",
    "zhangliao_teen": "A tall lean teenage youth of sixteen from the northern frontier, smooth cheeks, strong straight eyebrows, sharp brave eyes, lightly tanned skin, hair in a high topknot with a black cloth strip, "
                      "wearing a dark grey hemp Han robe with a wide V-shaped crossed collar over a white inner collar and a short sheepskin vest, a spear shaft over his shoulder, bold serious expression.",
    "zhangliao": "A brave formidable general about thirty, strong handsome angular face, short trimmed black mustache and short beard, fierce steady eyes, "
                 "wearing dark iron lamellar armor over a deep blue Han robe with a black cloak and an iron helmet with a small black plume, fearless calm commanding expression.",
    "sunquan_child": "A sturdy eight-year-old boy of a warrior family, round youthful face with a broad square little jaw and a wide mouth, smooth cheeks, unusually light grey-green bright eyes, hair in a small topknot with a dark red cloth band, "
                     "wearing a dark red hemp Han robe with a wide V-shaped crossed collar over a white inner collar, calm watchful serious expression, a wholesome children's portrait.",
    "sunquan_teen": "A sturdy teenage youth of fourteen, soft youthful face with a broad squarish chin and a wide firm mouth, smooth cheeks, slender neck and slim shoulders, unusually light grey-green steady eyes, hair in a topknot with a dark red ribbon, "
                    "wearing a dark crimson silk Han robe with a wide black V-shaped crossed collar over a white inner collar, composed mature-beyond-his-years expression.",
    "sunquan": "A young ruler about twenty-five, broad square jaw and a wide mouth, unusually light grey-green eyes, short reddish-brown beard and mustache, sturdy build, "
               "wearing a dark crimson silk Han robe with a black and gold V-shaped crossed collar over a white inner collar and a golden hair crown, shrewd calm self-possessed expression.",
    "liuxie_child": "A delicate nine-year-old boy prince, pale fair gentle face, smooth cheeks, large clear sad intelligent eyes, hair neatly in a small topknot with a small gold hair crown, "
                    "wearing a fine black silk Han robe with a wide red V-shaped crossed collar over a white inner collar, quiet solemn dignified expression, a wholesome children's portrait.",
    "liuxie_teen": "A slender teenage boy emperor of fifteen, pale fair refined face, smooth cheeks, clear intelligent eyes shadowed with weariness, "
                   "wearing a slightly worn black imperial Han robe with a wide red V-shaped crossed collar over a white inner collar and a black tongtian crown, dust of a hard journey, quiet resilient dignified expression.",
    "liuxie": "A refined melancholy young emperor about twenty-five, pale fair gentle face, thin neat mustache and a small short beard, clear intelligent sorrowful eyes, "
              "wearing a black imperial Han robe embroidered with red and gold with a wide red V-shaped crossed collar over a white inner collar and a black tongtian crown, restrained quietly enduring expression.",
    # ── 第五批：涼州、江東、河北、呂布麾下、益州；魯肅 184 年未成年 ──
    "hansui": "A cunning veteran frontier rebel leader about fifty from Liang province, weathered lean face, sly narrow knowing eyes, long greying beard, "
              "wearing a dark brown robe with a wide V-shaped crossed collar over a white inner collar under a thick grey fur cloak and a black felt cap, a faint calculating smile.",
    "zhangxiu": "A young vigorous frontier general about twenty-eight from Liang province, lean hard handsome face, short black mustache, sharp wary eyes, "
                "wearing dark lamellar armor over a dark green Han robe with a short fur collar and an iron helmet with a red tassel, a spear shaft beside him, guarded proud expression.",
    "liuzhang": "A soft-spoken mild governor about thirty-five, plump pale gentle face, small neat mustache and short beard, kind hesitant timid eyes, "
                "wearing a rich dark red and black official silk robe with a wide V-shaped crossed collar over a white inner collar and a tall black official cap, polite uncertain expression.",
    "huanggai": "A stern veteran general about forty from the south, dark weathered face, thick black beard, strict severe eyes, "
                "wearing black iron lamellar armor over a dark red Han robe and a black cloth headband, an iron whip resting on his shoulder, grim loyal unyielding expression.",
    "lusu_child": "A sturdy generous-looking twelve-year-old boy of a wealthy gentry family, round open youthful face, smooth cheeks, bright frank eyes, hair in a small topknot with a brown cloth band, "
                  "wearing a good brown silk Han robe with a wide V-shaped crossed collar over a white inner collar, warm candid smile, a wholesome children's portrait.",
    "lusu_teen": "A tall broad-shouldered teenage youth of sixteen of a wealthy gentry family, open honest face, smooth cheeks, bright frank eyes, hair in a topknot with a brown silk ribbon, "
                 "wearing a fine brown silk Han robe with a wide V-shaped crossed collar over a white inner collar and a light leather bracer on one forearm, warm generous candid expression.",
    "lusu": "A big generous frank gentleman about thirty, broad open honest face, short neat black beard, bright sincere eyes, "
            "wearing a fine dark brown silk Han robe with a wide V-shaped crossed collar over a white inner collar and a black scholar cap, warm steady thoughtful expression.",
    "taishici": "A tall heroic warrior about twenty-five, handsome long face with a fine long black beard, sharp eagle-like eyes, long powerful arms, "
                "wearing dark lamellar armor over a dark blue Han robe, a bow and quiver of arrows on his back, hair in a topknot with a black cloth band, bold righteous expression.",
    "ganning": "A flamboyant swaggering river pirate chief about twenty-five, bold rakish handsome face, short black mustache, laughing fierce eyes, "
               "wearing a bright colorful brocade Han robe with a wide V-shaped crossed collar over a white inner collar with a broad embroidered sash hung with small bronze bells, a long pheasant tail feather in his headband, reckless cocky grin.",
    "yanliang": "A huge fierce general about thirty-five from Hebei, broad dark heavy face, thick black full beard, glaring eyes, "
                "wearing heavy black iron lamellar armor over a dark red robe and an iron helmet with a black plume, savage imposing expression.",
    "wenchou": "A ferocious ugly brute general about thirty-five from Hebei, rough lumpy face with a flat nose and a heavy jaw, bristling short brown-black beard, wild tiger-like eyes, messy hair under a bronze headband, "
               "wearing dark bronze-scaled armor over an ochre robe with a tiger fur collar, snarling battle-hungry expression.",
    "gaoshun": "A disciplined upright stern general about thirty, lean austere clean face, short neat black beard, steady serious eyes, "
               "wearing plain well-kept dark iron lamellar armor over a plain grey Han robe with a wide V-shaped crossed collar over a white inner collar and a simple iron helmet, firm incorruptible silent expression.",
    "huaxiong": "A towering powerful frontier general about thirty-five from Liang province, big bold face, thick black beard, fierce arrogant eyes, broad shoulders, "
                "wearing heavy iron lamellar armor with a dark wolf fur collar over a black robe and an iron helmet with a red plume, overbearing challenging expression.",
    # ── 第六批：袁紹謀士、徐州名士、二喬；陳登、二喬 184 年未成年（二喬生年不詳，取推估） ──
    "tianfeng": "A blunt outspoken upright strategist about forty-five, gaunt stern long face, long black beard streaked with grey, fiery honest eyes under knitted brows, "
                "wearing a dark grey official Han robe with a wide V-shaped crossed collar over a white inner collar and a tall black jinxian scholar cap, frowning uncompromising expression.",
    "jushou": "A calm far-sighted strategist about forty, composed square face, neat black beard, deep steady thoughtful eyes, "
              "wearing a dark navy blue official Han robe with a wide V-shaped crossed collar over a white inner collar and a tall black jinxian scholar cap, serious quietly loyal expression.",
    "chendeng_teen": "A confident teenage youth of sixteen from a gentry family of Xu province, lean clever face, smooth cheeks, slender neck, sharp lively ambitious eyes, hair in a topknot with a dark green silk ribbon, "
                     "wearing a dark green silk Han robe with a wide V-shaped crossed collar over a white inner collar, bold self-assured little smile.",
    "chendeng": "A bold ambitious official about thirty, lean clever face with a slightly pale complexion, thin mustache and a short beard, sharp lively shrewd eyes, "
                "wearing a dark green official Han robe with a wide V-shaped crossed collar over a white inner collar and a black official cap, confident daring half smile.",
    "mizhu": "A wealthy refined merchant-gentleman about thirty-five, round gentle well-fed face, neat short black beard, kind courteous eyes, "
             "wearing a fine tasteful dark gold-brown silk Han robe with a wide V-shaped crossed collar over a white inner collar and a black scholar cap, a jade pendant at the belt, gentle polite generous expression.",
    "daqiao_child": "A gentle nine-year-old girl from a gentry family, round soft childlike face, calm sweet eyes, hair in two small childish buns tied with pale pink ribbons, "
                    "fully clothed in a modest pale pink cotton Han robe with a high-closed V-shaped crossed collar over a white inner collar, long sleeves, holding a small white flower, shy gentle smile, a wholesome children's portrait.",
    "daqiao_teen": "A graceful sixteen-year-old student from a gentry family, soft oval face, natural bare face, calm gentle eyes, black hair gathered into one simple low bun with a pale pink ribbon and a plain wooden hairpin, "
                   "fully clothed in a plain modest pale peach silk Han robe with a high-closed V-shaped crossed collar over a white inner collar, long loose sleeves, quiet serene expression, a wholesome dignified portrait of a student.",
    "daqiao": "A graceful gentle noblewoman about twenty-two, beautiful serene oval face, calm tender eyes, black hair in an elegant high bun with a white jade hairpin, "
              "fully clothed in layered pale peach and rose silk Han robes with a high-closed V-shaped crossed collar over a white inner collar, long wide sleeves, calm gentle dignified expression, a wholesome dignified portrait.",
    "xiaoqiao_child": "A lively seven-year-old girl from a gentry family, round bright childlike face, sparkling curious eyes, hair in two small childish buns tied with pale green ribbons, "
                      "fully clothed in a modest pale jade green cotton Han robe with a high-closed V-shaped crossed collar over a white inner collar, long sleeves, cheerful playful smile, a wholesome children's portrait.",
    "xiaoqiao_teen": "A bright graceful sixteen-year-old student from a gentry family, tall for her age, slender neck, longish oval face with a small pointed chin, natural bare face, sparkling clever eyes, black hair gathered into one simple bun with a pale green ribbon and a plain wooden hairpin, "
                     "fully clothed in a plain modest pale jade green silk Han robe with a high-closed V-shaped crossed collar over a white inner collar, long loose sleeves, bright gentle smile, a wholesome dignified portrait of a student.",
    "xiaoqiao": "A lively elegant noblewoman about twenty, beautiful bright heart-shaped face, sparkling clever eyes, black hair in an elegant bun with a small jade flower hairpin and a pale green ribbon, "
                "fully clothed in layered pale jade green and white silk Han robes with a high-closed V-shaped crossed collar over a white inner collar, long wide sleeves, bright graceful smile, a wholesome dignified portrait.",
    # ── 第七批：曹營；曹仁 184 年未成年 ──
    "xiahouyuan": "A swift energetic cavalry general about thirty, lean wiry sharp face, short black mustache and short beard, quick alert eyes, "
                  "wearing light dark iron lamellar armor over a black Han robe and a black cloth headband, a short cavalry bow on his back, eager restless bold expression.",
    "caoren_teen": "A rowdy bold teenage youth of sixteen from a gentry family, lean tanned face, smooth cheeks, slender neck, bright daring eyes, hair in a high topknot with a black cloth strip, "
                   "wearing a short dark grey hemp riding robe with a wide V-shaped crossed collar over a white inner collar with leather bracers, a hunting bow over his shoulder, reckless cocky closed-mouth grin.",
    "caoren": "A steady iron-willed general about thirty, broad square face, full short black beard, calm resolute eyes, "
              "wearing heavy black iron lamellar armor over a dark blue Han robe and an iron helmet, unshakable composed expression.",
    "xunyou": "A quiet unassuming strategist about thirty-eight, plain mild face that seems slow and dull at first glance, neat short black beard, deep calm watchful eyes, "
              "wearing a plain dark olive-grey Han robe with a wide V-shaped crossed collar over a white inner collar and a simple black scholar cap, modest reserved expression hiding sharp wisdom.",
    "chengyu": "A very tall imposing strategist about forty-five, long stern face, a magnificent long flowing black beard, sharp fierce ruthless eyes, "
               "wearing a dark charcoal Han robe with a wide V-shaped crossed collar over a white inner collar and a tall black jinxian scholar cap, hard cold decisive expression.",
    "xuhuang": "A disciplined solid general about thirty, sturdy square face, short neat black beard, steady serious eyes, "
               "wearing dark iron lamellar armor over a dark brown Han robe and an iron helmet, a great battle axe resting on his shoulder, calm stern dependable expression.",
    "zhanghe": "A clever skillful general about thirty from Hebei, refined handsome face for a soldier, trimmed mustache and short beard, intelligent alert calculating eyes, "
               "wearing well-made dark iron lamellar armor over a deep blue Han robe and an iron helmet with a blue tassel, composed shrewd confident expression.",
    # ── 第八批：荊州與其他；龐統 184 年未成年 ──
    "pangtong_child": "A plain sturdy five-year-old boy from a scholar family, round dark-skinned childlike face, thick eyebrows, smooth cheeks, curious solemn eyes, hair in two small childish tufts tied with brown cloth, "
                      "fully clothed in a modest plain brown cotton Han robe with a high-closed V-shaped crossed collar over a white inner collar, long sleeves, serious little expression, a wholesome children's portrait.",
    "pangtong_teen": "A plain homely teenage youth of fifteen from a scholar family, dark-skinned slightly rough face, thick bushy eyebrows, broad nose, smooth cheeks, slender neck, sharp clever eyes, hair in a simple topknot with a brown cloth strip, "
                     "wearing a plain somewhat untidy brown hemp Han robe with a wide V-shaped crossed collar over a white inner collar, unpretentious witty half smile.",
    "pangtong": "A homely unpolished strategist about twenty-eight, dark-skinned plain face, thick bushy eyebrows, upturned broad nose, short scruffy black beard, brilliant sharp eyes, "
                "wearing a loose slightly rumpled dark brown Han robe with a wide V-shaped crossed collar over a white inner collar and a simple black scholar cap, a feather fan tucked at the belt, carefree confident wry smile.",
    "xushu": "A former wandering swordsman turned scholar about thirty, lean upright face, neat short black beard, earnest loyal warm eyes, "
             "wearing a plain dark blue-grey Han robe with a wide V-shaped crossed collar over a white inner collar and a black scholar cap, a plain sword at his belt, sincere modest steady expression.",
    "huangzhong": "A veteran general about fifty-five, weathered strong face, long greying white beard, fierce bright undimmed eyes, "
                  "wearing dark iron lamellar armor over a dark red Han robe and an iron helmet, a great longbow on his back, proud vigorous unyielding expression.",
    "weiyan": "A fierce proud general about thirty, dark reddish face, bold heavy brows, thick short black beard, arrogant intense eyes, "
              "wearing heavy dark iron lamellar armor over a crimson Han robe and an iron helmet, a long-handled broad blade on his shoulder, haughty aggressive confident expression.",
    "zhanglu": "A Daoist religious lord about forty, calm long face, neat long black beard, serene mysterious eyes, "
               "wearing flowing black and deep yellow Daoist robes with a wide V-shaped crossed collar over a white inner collar and a black Daoist crown, holding a whisk, composed solemn benevolent expression.",
    "kongrong": "A proud brilliant Confucian scholar-official about forty, refined thin face, neat long black beard, bright witty disdainful eyes, "
                "wearing an elegant deep crimson official Han robe with a wide V-shaped crossed collar over a white inner collar and a tall black jinxian scholar cap, haughty eloquent cultured expression.",
    # ── 第九批：討董前後 ──
    "dingyuan": "A rough brave frontier governor about fifty from Bing province, weathered stern square face, grey-streaked short beard, hard straightforward eyes, "
                "wearing dark iron lamellar armor over a dark green official Han robe with a wide V-shaped crossed collar and a black official cap, a sword at his belt, blunt stern commanding expression.",
    "liru": "A cunning cold strategist about thirty-five, thin pale narrow face, thin mustache and a small pointed goatee, sly calculating narrowed eyes, "
            "wearing a dark purple Han robe with a wide V-shaped crossed collar over a white inner collar and a black scholar cap, faint sinister knowing smile.",
    "guosi": "A crude violent frontier general about thirty-five from Liang province, broad coarse face, bushy unkempt black beard and thick sideburns, wild brutish bulging eyes, "
             "wearing rough dark iron lamellar armor over a dull ochre robe with a brown leather cap and a horse whip in his belt, loud reckless savage grin.",
    "zhangmiao": "A generous chivalrous nobleman-governor about forty, handsome open frank face, neat black beard, warm bold sincere eyes, "
                 "wearing a fine deep teal official Han robe with a wide V-shaped crossed collar over a white inner collar and a black official cap, a jade pendant at the belt, magnanimous confident expression.",
    "baoxin": "A righteous resolute commander about thirty-five, lean upright honest face, short neat black beard, clear determined eyes, "
              "wearing dark iron lamellar armor over a deep slate blue Han robe and an iron helmet, upright brave steadfast expression.",
    "hanfu": "A timid indecisive provincial governor about fifty, soft plump pale face, sparse grey-streaked beard, anxious hesitant wavering eyes, "
             "wearing a rich dark plum-red official Han robe with a clearly visible wide V-shaped crossed wrap collar (left lapel over right) over a white inner collar and a tall black jinxian official cap, nervous uncertain expression.",
    # ── 第十批：劉備班底 ──
    "sunqian": "A gentle courteous diplomat about thirty-five, mild kind oval face, neat short black beard, warm patient eyes, "
               "wearing a plain olive-green Han robe with a wide V-shaped crossed collar over a white inner collar and a black scholar cap, polite amiable calm expression.",
    "jianyong": "A carefree witty easygoing scholar about thirty-five, relaxed round face, casual short black beard, amused twinkling eyes, "
                "wearing a loose slightly rumpled light grey-blue Han robe with a wide V-shaped crossed collar over a white inner collar and a soft black cloth headwrap, a small wine cup in hand, lazy mischievous grin.",
    "mifang": "A soft pampered officer from a rich merchant family about thirty, plump fleshy face, thin mustache and small beard, shifty uneasy eyes, "
              "wearing iron lamellar shoulder guards and chest armor over a rich dark mustard-gold silk Han robe with a clearly visible wide V-shaped crossed wrap collar (left lapel over right) over a white inner collar and a black cap, smug yet insecure expression.",
    "ganfuren": "A gentle beauty of humble origin about twenty, delicate oval face with flawless fair jade-like skin, calm kind eyes, black hair in a simple low bun with one plain silver hairpin, "
                "fully clothed in a simple modest pale grey-blue cotton Han robe with a high-closed V-shaped crossed collar over a white inner collar, long wide sleeves, quiet gentle modest expression, a wholesome dignified portrait.",
    "mifuren": "A refined noble lady from a wealthy family about twenty-two, graceful soft oval face, gentle resolute eyes, black hair in an elegant bun with gold hairpins, "
               "fully clothed in layered ivory and soft golden silk Han robes with a high-closed V-shaped crossed collar over a white inner collar, long wide sleeves, serene dignified kind expression, a wholesome dignified portrait.",
    # ── 第十一批：孫家舊部 ──
    "handang": "A tough veteran cavalry archer about thirty-five from Liaoxi in the far north, lean hard weathered face, short black beard, keen steady eyes, "
               "wearing dark iron lamellar armor over a dark grey-green robe and a fur-trimmed iron helmet, a horn bow on his back, quiet tough reliable expression.",
    "zumao": "A loyal brave general about thirty-five, honest square face, short black beard, devoted steady eyes, "
             "wearing dark iron lamellar armor over a dark red robe and a bright red cloth headscarf, a sword at his belt, faithful fearless expression.",
    "zhuzhi": "A steady capable officer-administrator about thirty-five, calm square face, neat black beard, prudent wise eyes, "
              "wearing light iron armor over a dark navy Han robe with a wide V-shaped crossed collar over a white inner collar and a black official cap, composed reliable expression.",
    "zhangzhao": "A stern upright senior scholar-minister about forty-five, long strict face, a long neat black beard streaked with grey, severe unflinching eyes, "
                 "wearing a dark brown official Han robe with a wide V-shaped crossed collar over a white inner collar and a tall black jinxian cap, holding a bamboo scroll, stern frowning admonishing expression.",
    "zhanghong": "An elegant gentle literary scholar about thirty-five, refined calm face, neat short black beard, thoughtful kind eyes, "
                 "wearing a pale grey-green Han robe with a wide V-shaped crossed collar over a white inner collar and a black scholar cap, a writing brush in hand, gentle cultured expression.",
    "wufuren": "A wise dignified noblewoman about thirty-five, the mother of a noble house, calm handsome mature face, intelligent steady eyes, black hair in a dignified high bun with jade hairpins, "
               "fully clothed in layered deep indigo and silver-grey silk Han robes with a high-closed V-shaped crossed collar over a white inner collar, long wide sleeves, composed wise commanding gentle expression, a wholesome dignified portrait.",
    # ── 第十二批：曹營將領 ──
    "caohong": "A brash wealthy cavalry general about thirty, broad ruddy face, thick short black beard, bold greedy eyes, "
               "wearing ornate dark iron lamellar armor with gilded edges over a dark red robe and an iron helmet, a gold ring on his finger, brash boastful grin.",
    "yujin": "A strict severe disciplinarian general about thirty-five, hard stern square face, short neat black beard, cold strict eyes, "
             "wearing very tidy black iron lamellar armor over a dark grey robe and an iron helmet, rigid unsmiling stern expression.",
    "yuejin": "A short small but fierce brave general about thirty, compact wiry build, sharp tough face, short black beard, fiery eyes, "
              "wearing dark iron lamellar armor over a dark ochre-brown robe and an iron helmet, a short spear in hand, fearless eager expression.",
    "lidian": "A young studious scholar-general about twenty-five, refined calm modest face, thin short black mustache, gentle intelligent eyes, "
              "wearing neat light iron armor over a dark teal Han robe and a black scholar cap, a book scroll tucked at his belt, humble courteous composed expression.",
    # ── 第十三批：袁紹陣營 ──
    "shenpei": "An unbending loyal stern minister about forty-five from Hebei, hard rigid long face, neat long black beard, fierce stubborn upright eyes, "
               "wearing a dark charcoal-blue official Han robe with a wide V-shaped crossed collar over a white inner collar and a tall black jinxian cap, proud stern unyielding expression.",
    "fengji": "A scheming ambitious advisor about forty, thin sharp face, thin mustache and narrow goatee, crafty jealous eyes, "
              "wearing a dark slate-purple Han robe with a wide V-shaped crossed collar over a white inner collar and a black scholar cap, sly calculating expression.",
    "guotu": "A smooth flattering self-serving advisor about forty, well-fed pale face, neat short black beard, smug evasive eyes, "
             "wearing a rich dark green silk official Han robe with a wide V-shaped crossed collar over a white inner collar and a black official cap, ingratiating smug smile.",
    "xuyou": "A greedy arrogant clever schemer about forty, gaunt sharp face, wispy mustache and thin pointed beard, shrewd boastful eyes, "
             "wearing a flashy dark gold-brown silk Han robe with a wide V-shaped crossed collar over a white inner collar and a black scholar cap, conceited sneering smirk.",
    "chunyuqiong": "A proud veteran general about fifty, heavy ruddy face with a reddish nose from drinking, thick grey-streaked beard, haughty bleary eyes, "
                   "wearing heavy dark iron lamellar armor over a dark crimson robe and an iron helmet with a red plume, arrogant complacent expression.",
    "quyi": "A fierce hardened frontier commander about thirty-five from Liang province, harsh lean face, thick short black beard, bold cocky eyes, "
            "wearing battered dark iron lamellar armor over a dark brown robe and an iron helmet, a heavy crossbow in hand, arrogant fearless expression.",
}

# 面板採用的那一張（art/portraits/名字_01.png）的種子
PICKED = {
    "hejin": 1032484210, "zhangrang": 11, "yuanshao": 2076722201, "yuanshu": 824158190, "zhujun": 752896348, "dongzhuo": 357422490,
    "wangyun": 423085688, "lvbu": 91771244, "gongsunzan": 995206698, "xushao": 977477452, "xunyu": 1691230166, "huatuo": 1180542187,
    "jiaxu": 1332276510, "dianwei": 387067127, "xuchu": 188747340, "xiahoudun": 1334523700, "mayuanyi": 873563700, "zhangliang": 620231441,
    "zhangbao": 1596361984, "liuyan": 976339152,
    "guojia": 878460245, "guojia_child": 359637045, "sunce": 1434115042, "sunce_child": 816623829, "zhaoyun": 1452044142,
    "zhaoyun_child": 81488954, "zhouyu": 938468082, "zhouyu_child": 1869511932, "zhugeliang": 1561059950, "zhugeliang_child": 1229599552,
    "sunce_teen": 112, "zhouyu_teen": 201, "zhugeliang_teen": 303, "diaochan_teen": 411,
    "yangbiao": 776720900, "liubiao": 2027271480, "taoqian": 1635483029, "liuyu": 1585575238, "mateng": 220493034, "chengong": 451234001,
    "caiyong": 249122515, "lijue": 204081152, "chengpu": 212993813, "zhangliao_teen": 948871266, "zhangliao": 1311265758, "sunquan_child": 1017304721,
    "sunquan_teen": 1403, "sunquan": 700250067, "liuxie_child": 167062833, "liuxie_teen": 703269980, "liuxie": 1869230022,
    "hansui": 248429874, "zhangxiu": 1203093538, "liuzhang": 350272319, "huanggai": 1109640451, "lusu_child": 698640217, "lusu_teen": 388290345,
    "lusu": 320890495, "taishici": 495591449, "ganning": 1614636255, "yanliang": 744794038, "wenchou": 1372834007, "gaoshun": 1393894734,
    "huaxiong": 1644071170,
    "tianfeng": 561372042, "jushou": 1773671616, "chendeng_teen": 48970077, "chendeng": 855167589, "mizhu": 1230220872, "daqiao_child": 601,
    "daqiao_teen": 611, "daqiao": 623, "xiaoqiao_child": 632, "xiaoqiao_teen": 672, "xiaoqiao": 653,
    "xiahouyuan": 654677603, "caoren_teen": 702, "caoren": 1517458090, "xunyou": 1881516884, "chengyu": 443182368, "xuhuang": 1273217886, "zhanghe": 740331418,
    "pangtong_child": 1946207405, "pangtong_teen": 670219263, "pangtong": 195466388, "xushu": 1112541289, "huangzhong": 135082822, "weiyan": 221950492,
    "zhanglu": 2028102829, "kongrong": 1073328042,
    "dingyuan": 768361176, "liru": 137225327, "guosi": 1158811766, "zhangmiao": 1782655956, "baoxin": 446857246, "hanfu": 902,
    "sunqian": 863182836, "jianyong": 1215996510, "mifang": 1003, "ganfuren": 1406585705, "mifuren": 2063058690,
    "handang": 789583751, "zumao": 10635418, "zhuzhi": 1045424541, "zhangzhao": 3999523, "zhanghong": 1146041933, "wufuren": 788221409,
    "caohong": 470368838, "yujin": 216621684, "yuejin": 1318444712, "lidian": 782334151,
    "shenpei": 1096639966, "fengji": 342421830, "guotu": 1059260948, "xuyou": 833335090, "chunyuqiong": 1236425034, "quyi": 2042215549,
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
