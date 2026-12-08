# AGENTS.md 鈥?Ting-Tools

鑷敤 AI 宸ュ叿鍚堥泦銆備竷涓伐鍏峰郊姝ょ嫭绔嬶紱鍙湁鐢ㄦ埛鏄庣‘瑕佸仛鑺傜洰鏃讹紝鎵嶇敤 `screen-pack` 鍑虹珫灞?HTML锛屾垨鐢?`speak-pack` 鍑哄彛鎾?/ 璺熻褰曞睆椤点€傝嫳璇窡璇昏嚜鐢ㄧ粌涔犺蛋 `english-pack`锛屼笉瑕佸啓鎴愬綍灞忔湡娆°€?

## 鐩綍

```text
Ting-Tools/
鈹溾攢鈹€ AGENTS.md
鈹溾攢鈹€ episodes/<璧涢亾>/YYYY-MM-DD_涓婚/
鈹斺攢鈹€ tools/
    鈹溾攢鈹€ stock-data/        # 鍙栨暟锛涜鎯呯洿璇婚€氳揪淇★紝浠呰储鎶ョ紦瀛橈紙宸ュ叿鍐咃級
    鈹溾攢鈹€ screen-pack/       # 褰曞睆 HTML锛涜瑙夎鑼冨凡瀹氱
    鈹溾攢鈹€ speak-pack/        # 鍙ｆ挱 / 璺熻 9:16 褰曞睆 HTML
    鈹溾攢鈹€ english-pack/      # 鑷敤鑻辫璺熻缁冧範椤碉紙妯増锛屼笉鏄綍灞忥級
    鈹溾攢鈹€ stock-screener/    # 閫夎偂 + 鍩烘湰闈?浼板€煎垎鏋?
    鈹溾攢鈹€ platform-trends/   # 璺ㄥ钩鍙扮儹姒滐紱鍏?Key 涓夊
    鈹斺攢鈹€ interactive-pack/  # 鎶栭煶/B绔橳oy/灏忕孩涔?绂荤嚎浜掑姩 HTML
```

## 涓€鏈熻妭鐩綊妗?

鍚屼竴鏈熺殑**鎵€鏈変骇鐗?*鏀捐繘鍚屼竴涓洰褰曪細

```text
episodes/<璧涢亾>/YYYY-MM-DD_涓婚/     # 鎴愮墖
  index.html
  meta.json                    # 鍚?"cache": "cache/鈥?
  interactive/ 鈥?              # 浜掑姩鍖咃紙濡傛湁锛?

cache/<鍒嗘瀽鍚?/                  # 鍒嗘瀽/閫夎偂缁撴灉锛堜粨搴撴牴锛夛紱璐㈡姤鍘熷缂撳瓨瑙?stock-data/cache
  鈥sv / 鈥son
```

鍒嗘瀽鍚嶉€氬父涓庢湡娆℃枃浠跺す鍚屽悕锛坄YYYY-MM-DD_涓婚`锛夛紱鏈珛棰樻帰鏁扮敤濡?`trends_2026-11-05`銆? 
涓嶈鍐欏埌 `tools/*/output/` 鎴栦粨搴撴牴 `output/`銆俙english-pack` 鐨勭粌涔犻〉鍐欏埌璇ュ伐鍏疯嚜宸辩殑 `practice/` 鐩綍锛屼笉瑕佹斁鍏?`episodes/`銆?

## 宸ュ叿鍚勮嚜鐙珛

`stock-data`銆乣stock-screener`銆乣platform-trends`銆乣screen-pack`銆乣speak-pack`銆乣interactive-pack`銆乣english-pack` 鍒嗗紑璋冪敤銆傜儹搴﹂粯璁ゅ彧缁欐暟鎹紱閫夎偂鍚嶅崟榛樿鍙粰鏁版嵁銆傚崟鑲?PE/鍩烘湰闈㈣蛋 `analyze_symbol.py` 鏃?*榛樿鍐欏嚭妯増鍒嗘瀽椤?* `cache/pe_<浠ｇ爜>_<琛屾儏鏃?/index.html`锛堜富鍥?+ 涓嬫柟鑹插甫锛岀敾娉曡 `tools/stock-screener/docs/鍒嗘瀽鍙ｅ緞.md`锛夛紝涓嶆槸褰曞睆 HTML銆傛病蹇呰涓嶈璋冪敤 `screen-pack` 鍑虹珫灞?HTML锛涘彧鏈夌敤鎴锋槑纭銆屽綍灞?/ 鍑轰竴鏈?/ 鍋氳妭鐩€嶆椂鎵嶇敓鎴愩€傚彛鎾?/ 璺熻褰曞睆椤佃蛋 `speak-pack`锛屼笉瑕佹敼 `screen-pack` 鐨勮偂绁ㄥ綍灞忔瘝鐗堛€傝嚜鐢ㄨ嫳璇窡璇荤粌涔犺蛋 `english-pack`锛屼笉瑕佸拰 `speak-pack` 娣风敤锛屼篃涓嶈鏀瑰凡鏈夋湡娆°€?

## 宸ヤ綔娴?

### 1锛夋暟鎹垎鏋愶紙鍏堟煡鑳藉姏锛屽嬁涔卞姞宸ュ叿锛?

1. 鍏堢湅鍙栨暟鍜屽垎鏋愬伐鍏疯兘鍚﹁鐩栵紙`stock-data`銆乣stock-screener`銆乣platform-trends`锛夈€?
2. **鏈夎兘鍔涘氨鐩存帴璋冪敤**銆備笉瑕佷负浜嗗嚭鍥惧幓璋冪敤 `screen-pack`銆?
3. **鍚屼竴绫婚渶姹傚弽澶嶅嚭鐜?*鍐嶅皝瑁咃紱涓嶈涓€鎻愭柊闇€姹傚氨鏂板缓宸ュ叿銆?
4. 鍙湁鐢ㄦ埛鏄庣‘瑕佹眰鎴愮墖鏃讹紝鎵嶈繘鍏ヤ笅闈㈢殑鑺傜洰娴佺▼銆?

### 2锛夌敓鎴愪竴鏈熻妭鐩?

1. 璺?`tools/screen-pack` 娴佹按绾匡紙鍙栨暟 `stock-data`锛屽垎鏋?`stock-screener`锛夈€?
2. 鍐欏叆 `episodes/<璧涢亾>/YYYY-MM-DD_涓婚/index.html`銆?
3. **绂佹**鎵嬪啓鏁撮〉褰曞睆 / 浜掑姩鎴愮墖 HTML銆傚竷灞€ / 澶у皬 / 涓婚浠? 
   `tools/screen-pack/docs/9-16-褰曞睆瑙勮寖.md` 涓庢瘝鐗堜负鍑嗏€斺€?*鎹㈡湡鍙崲鍐呭**銆? 
   杩欐潯绾︽潫鍙拡瀵硅妭鐩垚鐗囷紙`screen-pack` / `speak-pack` / `interactive-pack`锛夛紝涓嶈濂楃敤鍒?`english-pack` 鐨勫彲澶嶇敤缁冧範椤垫ā鏉裤€?

```bash
cd tools/screen-pack
pip install -r requirements.txt
pip install -r ../stock-data/requirements.txt
python scripts/generate_stock_html.py <鍚嶇О鎴栦唬鐮? [--theme 涓婚] [--date YYYY-MM-DD] [--niche finance]
```


### 3锛夎法骞冲彴鐑害锛堝钩鍙颁笂浠€涔堝湪鐏級

鍏?Key 鎷?B绔欑儹闂ㄤ綔鍝併€佸井鍗氱儹鎼溿€佹姈闊崇儹璇嶏紱姹囨€昏禌閬撲笌璇濋銆傚皬绾功 / 瑙嗛鍙锋湭鎺ュ叆銆傝鑼冭 `tools/platform-trends/docs/鏁版嵁婧愯鑼?md`銆?

**榛樿鍙粰鏁版嵁鎽樿**銆傛湭鏄庣‘璇磋褰曞睆鑺傜洰鏃讹紝涓嶈鍑?HTML锛涢渶瑕佸綍灞忔椂鍐嶅姞 `--html`銆?

```bash
cd tools/platform-trends
pip install -r requirements.txt
python scripts/analyze_trends.py
# 褰曞睆鑺傜洰鎵嶅姞锛?-html --theme 浠婃棩鐑害
```


### 4锛夐€夎偂涓庝及鍊煎垎鏋?

鎶€鏈潰绛涢€?+ 鍩烘湰闈㈤潰鏉?PE銆傚彇鏁板彧璧?`stock-data` 鐨勮兘鍔涜〃锛坄tools/stock-data/AGENTS.md`锛夈€傚垎鏋愬彧璧?`tools/stock-screener/AGENTS.md`锛氬崟鑲＄敤 `scripts/analyze_symbol.py`锛堥粯璁ゅ啓鍑烘í鐗?PE 椤碉紝鎭掔敓鐢靛瓙閭ｇ锛涗笉鏄綍灞忥級锛屽叏 A 鑲℃伅鐜囩敤 `scripts/div_yield.py`锛屽ご閮?ETF 鎸佹湁瑙勬ā鍗犳瘮鐢?`scripts/etf_market_share.py`锛屽叏甯傚満绛涢€夌敤 `scripts/run_screener.py --config`銆備笉璋冪敤 `screen-pack`銆?

```bash
cd tools/stock-screener
pip install -r ../stock-data/requirements.txt
pip install -r requirements.txt
python scripts/analyze_symbol.py <鍚嶇О鎴栦唬鐮?
python scripts/div_yield.py
python scripts/etf_market_share.py
# 鏃ョ嚎绛涢€夐厤缃綅鍏堢┖鐫€锛岃鍒欏悎骞跺悗鍐嶏細
# python scripts/run_screener.py --config configs/<閰嶇疆>.yaml
```


### 5锛変簰鍔?HTML锛堟姈闊充簰鍔ㄧ┖闂?/ B绔?Toy / 灏忕孩涔﹀皬宸ュ叿锛?

鎸夊钩鍙扮绾垮寘瑙勮寖鐢熸垚鍙笂浼?zip锛?*涓嶆槸** 9:16 褰曞睆椤碉紱鍐欏叆**鍚屼竴鏈?* episodes 鐩綍銆傝鑼冭 `tools/interactive-pack/docs/骞冲彴瑙勮寖.md`銆?

```bash
cd tools/interactive-pack
python scripts/cli.py --platform common generate \
  --content examples/sample.json \
  --theme 浠婃棩鐑害閫熻 \
  --date 2026-11-05 \
  --niche finance
# -> episodes/finance/2026-11-05_浠婃棩鐑害閫熻/interactive/ + interactive-common.zip
```

榛樿 `common` 鍙繃涓夌鏍￠獙锛涗粎鎶栭煶/B绔欏崟鏂囦欢鏃跺姞 `--single --platform douyin|bilibili`銆?

### 6锛夊彛鎾?/ 璺熻褰曞睆

鎸変富棰樺彞鐢熸垚 9:16 鍙ｆ挱椤碉細涓棿鐣欑┖缁欏悗鏈熷彔鐢婚潰锛屽瓧骞曟斁鍦ㄥ畨鍏ㄥ尯椤堕儴銆佸乏瀵归綈銆傝瑙夎鑼冭 `tools/speak-pack/docs/9-16-鍙ｆ挱褰曞睆瑙勮寖.md`銆傚彧鏈夌敤鎴锋槑纭鍋氬彛鎾?/ 璺熻鑺傜洰鏃舵墠鐢熸垚锛?*鎹㈡湡鍙崲 JSON 鍐呭**銆?

```bash
cd tools/speak-pack
python scripts/generate_speak_html.py examples/sample.json --theme 璺熻鍚嶈█ --date 2026-11-16 --niche english
python scripts/serve_episode.py ../../episodes/english/2026-11-16_璺熻鍚嶈█
```

### 7锛夎嚜鐢ㄨ嫳璇窡璇荤粌涔?

妯増缁冧範椤碉紝涓€娆′竴鍙ワ細鍚師鍙ャ€佽皟璇€熴€佸惊鐜窡璇伙紝鏍囧嚭鐢熻瘝鍜屼腑鏂囨剰鎬濓紝鍙殣钘忓瓧骞曡嚜娴嬨€傘€屼細浜?/ 鍐嶇粌銆嶇殑杩涘害瀛樺湪鏈満娴忚鍣ㄣ€傝绋嬬敤 JSON锛岀敓鎴愮粨鏋滃湪 `tools/english-pack/practice/<璇剧▼id>/`锛?*涓嶈**鍐欏叆 `episodes/`銆傝鑼冭 `tools/english-pack/docs/璺熻缁冧範瑙勮寖.md`銆傜粌涔犻〉妯℃澘鍙湪璇ュ伐鍏?`src/` 閲岀洿鎺ョ淮鎶ゃ€?

```bash
cd tools/english-pack
python scripts/generate_practice.py courses/frontend-workplace.json
python scripts/serve_practice.py --port 8781
```

## 缁熶竴 CLI锛堝彲閫夊叆鍙ｏ級

浠撳簱鏍圭殑 `ting_tools/`锛坄python -m ting_tools`锛屾垨 `python ting.py`锛夊彧鍋氬瓙鍛戒护杞彂鍒板悇宸ュ叿鐜版湁鑴氭湰锛屼笉鍚彇鏁般€佸垎鏋愭垨鐢绘硶閫昏緫銆備笂闈㈠悇宸ヤ綔娴佺殑瑙勫垯涓嶅彉锛涘悇宸ュ叿鐩綍涓嬪師鏉ョ殑 `python scripts/...` 鐢ㄦ硶涓嶅彉銆?

```bash
python -m ting_tools --help
python -m ting_tools screen stock <鍚嶇О鎴栦唬鐮?      # = tools/screen-pack/scripts/generate_stock_html.py
python -m ting_tools screen etf                    # = tools/screen-pack/scripts/generate_etf_episode.py
python -m ting_tools screener analyze <鍚嶇О鎴栦唬鐮?  # = tools/stock-screener/scripts/analyze_symbol.py
python -m ting_tools screener div-yield            # = tools/stock-screener/scripts/div_yield.py
python -m ting_tools screener etf-share            # = tools/stock-screener/scripts/etf_market_share.py
python -m ting_tools trends analyze                # = tools/platform-trends/scripts/analyze_trends.py
python -m ting_tools interactive <鍘?cli.py 鍙傛暟>   # = tools/interactive-pack/scripts/cli.py
python -m ting_tools speak generate <绋夸欢.json>     # = tools/speak-pack/scripts/generate_speak_html.py
python -m ting_tools english generate [璇剧▼.json]   # = tools/english-pack/scripts/generate_practice.py
```

## TypeScript CLI锛堣縼绉讳腑锛?

浠撳簱鏍圭殑 TypeScript 鍏ュ彛锛坄npm run ting` / `npx ting` / `npx tsx src/cli.ts`锛夋槸杩佺Щ涓殑缁熶竴 CLI銆?*闃舵 1 鍙彁渚涘府鍔╁拰銆屽皻鏈縼绉汇€嶅崰浣?*锛屼笉鎵ц鍙栨暟銆佸垎鏋愭垨鐢绘硶閫昏緫銆備笂闈㈠悇宸ヤ綔娴併€佸凡瀹氱瑙勮寖鍜?Python 鍏ュ彛锛坄python -m ting_tools` / `python ting.py`锛屼互鍙婂悇宸ュ叿鐩綍涓嬬殑 `python scripts/...`锛夐兘涓嶅彉锛屼粛璇峰厛鐢?Python 鎵ц銆?

闇€瑕?Node.js 18 鎴栨洿楂橈紙鏈満鍙敤 nvm 鐨?22.14.0锛歚nvm use 22.14.0`锛夈€傚湪浠撳簱鏍?`npm install` 鍚庯細

```bash
npm run ting -- --help
npm run ting -- screen stock <鍚嶇О鎴栦唬鐮?   # 闃舵 1锛氭彁绀哄皻鏈縼绉伙紝閫€鍑虹爜 3
```

閫€鍑虹爜锛歚0` 甯姪锛沗2` 鏈煡宸ュ叿/瀛愬懡浠わ紱`3` 宸茬煡鍛戒护浣嗗皻鏈縼绉汇€傚叡浜矾寰勭害瀹氬湪 `src/shared/paths.ts`锛堜粨搴撴牴銆乣episodes/<璧涢亾>/YYYY-MM-DD_涓婚/`銆乣cache/`锛夛紝鍚庣画闃舵澶嶇敤銆?

## TypeScript 杩佺Щ锛堝鐓т繚鐣?Python锛?

鏍圭洰褰?`src/` 涓鸿縼绉讳腑鐨?TypeScript 瀹炵幇銆?*涓嶈鍒犻櫎** `tools/` 涓?Python锛涘彛寰勬暟瀛椾互 `tools/stock-screener/docs/鍒嗘瀽鍙ｅ緞.md` 涓庣幇鏈?Python 涓哄噯锛岃縼绉诲彧鍏佽閲嶅啓瀹炵幇銆?

宸插彲鐢紙Node 鈮?18锛夛細

```bash
npm run compare:day          # 閫氳揪淇℃棩绾?Python vs TS
npm run compare:analysis     # 瀹樻柟 PE/PB/鑲℃伅鐜?Python vs TS
npm run analyze:symbol -- <浠ｇ爜>   # 鍐欏嚭 cache/pe_<浠ｇ爜>_<鏃?/snapshot.json
npm run ting -- stock-data day <浠ｇ爜> --start YYYY-MM-DD --end YYYY-MM-DD
npm run ting -- screener analyze <浠ｇ爜>
npm run english:generate -- [--out 鐩綍]
npm run speak:generate -- <绋夸欢.json> --out <涓存椂鐩綍>
npm run compare:etf-heads
npm run trends:compare       # trends analyze 绂荤嚎鏍锋湰 Python vs TS锛堜笉鎵撳缃戯級
npm run compare:div-yield
npm run compare:indicators
npm run compare:stock-snapshot   # 褰曞睆椤垫暟鎹眰锛堥潪 HTML锛?
npm run screener:run -- --config <閰嶇疆.json> --out D:/tmp/screener-smoke
npm run english:serve -- D:/tmp/ting-english-smoke --port 8781
npm run speak:serve -- D:/tmp/ting-speak-smoke --port 8777 --no-open
npm run interactive:generate -- --content <鍐呭.json> --out <涓存椂鐩綍> --no-zip
npm run ting -- interactive --platform xhs validate <鐩綍>
```

璇存槑锛歍S 鐗?`speak generate` / `interactive generate` 娴嬭瘯鏃跺繀椤绘樉寮?`--out`锛沗interactive generate` 涓嶅甫 `--out` 浼氶€€鍑虹爜 2锛屼笉浼氳嚜鍔ㄥ啓 episodes銆?

浠嶇敤 Python锛氬綍灞?HTML锛坰creen-pack锛夈€乼rends 鎶撳彇涓庡够鐏墖銆佸叏 A 鑲℃伅鐜囬〉銆丒TF 澶撮儴浠介椤点€佷綆浼板€肩瓫閫夈€乿aluation_page HTML銆?

## 宸插畾绋胯鑼冿紙鍕挎搮鑷敼鐢绘硶锛?

- 褰曞睆瑙嗚锛歚tools/screen-pack/docs/9-16-褰曞睆瑙勮寖.md` + deck 姣嶇増  
  鍗曡偂/鏉垮潡鍚屼竴濂楋細PE銆丳B銆佽偂浠凤紙鎴栫偣浣嶏級**鍚勭敤鐙珛绾佃酱**锛屽埢搴﹀彲闅愯棌銆佹偓娴湅鐪熷€硷紱绂佹鍏辩敤缁濆鍒诲害銆佺姝㈡湯鐐?100 褰掍竴
- 鍙ｆ挱 / 璺熻褰曞睆锛歚tools/speak-pack/docs/9-16-鍙ｆ挱褰曞睆瑙勮寖.md` + speak 姣嶇増锛堜笌鑲＄エ褰曞睆姣嶇増鍒嗗紑锛?
- 浜掑姩绂荤嚎鍖咃細`tools/interactive-pack/docs/骞冲彴瑙勮寖.md`锛堜笌褰曞睆姣嶇増鍒嗗紑锛?
- 鑷敤鑻辫璺熻锛歚tools/english-pack/docs/璺熻缁冧範瑙勮寖.md`锛堟í鐗堢粌涔犻〉锛屼笌褰曞睆姣嶇増鍒嗗紑锛?
- 鍙栨暟锛歚tools/stock-data/`锛堢紦瀛樺唴鍖?`tools/stock-data/cache/`锛?
- PE/鍩烘湰闈㈠垎鏋愬彛寰勶細`tools/stock-screener/docs/鍒嗘瀽鍙ｅ緞.md`

## 鍚堣

鐢熸垚鏁版嵁浠呬緵鍙傝€冿紝涓嶆瀯鎴愬喅绛栦緷鎹紱涓嶆巿鏉冨晢鐢紱璇峰嬁婊ョ敤銆?

## Phase 7
- See docs/phase7-notes.md: HK PE path + ETF share offline; gbbq native decrypt still TODO (parquet).

## Migration
- See docs/migration-status.md and docs/phase7-notes.md / phase8.
