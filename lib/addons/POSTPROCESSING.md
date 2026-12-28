# Postprocessing addons — المصدر والترخيص والتركيب

## المصدر

منسوخة حرفيًا (byte-identical، تم التحقق بـ`cmp`) من حزمة three المحلية في
المشروع: `node_modules/three@0.160.0/examples/jsm/` — نفس إصدار
`site/lib/three.module.js` (0.160). لم تُعدَّل أي استيرادات: الملفات تستورد
`three` (يحلّها الـimportmap الحالي في `index.html`) ومسارات نسبية
(`./Pass.js`، `../shaders/...`) محفوظة بنفس بنية المجلدات، فلا مصادر
خارجية ولا كسر لـCSP.

## الترخيص

MIT — Copyright © 2010-2023 three.js authors (نص الترخيص الكامل في
`node_modules/three/LICENSE` بالمشروع).

## الملفات المضافة (12 ملفًا، 39,202 بايت إجمالًا)

| الملف | بايت | ليه |
|---|---:|---|
| postprocessing/EffectComposer.js | 4,651 | مدير السلسلة |
| postprocessing/RenderPass.js | 1,915 | رسم المشهد HDR |
| postprocessing/UnrealBloomPass.js | 12,406 | توهج LED |
| postprocessing/BokehPass.js | 3,394 | عمق ميدان اختياري |
| postprocessing/OutputPass.js | 2,398 | ACES + sRGB من إعدادات renderer |
| postprocessing/ShaderPass.js | 1,576 | التدرج اللوني |
| postprocessing/Pass.js | 1,706 | قاعدة (اعتماد) |
| postprocessing/MaskPass.js | 2,231 | اعتماد EffectComposer |
| shaders/CopyShader.js | 571 | اعتماد Composer/Bloom |
| shaders/LuminosityHighPassShader.js | 1,192 | اعتماد Bloom |
| shaders/OutputShader.js | 1,393 | اعتماد OutputPass |
| shaders/BokehShader.js | 5,769 | اعتماد BokehPass |

## التركيب في tour.js

السلسلة: `RenderPass ← BokehPass (اختياري، مطفأ افتراضيًا) ←
UnrealBloomPass (strength 0.34، radius 0.45، threshold 2.3 — عتبة عالية
في HDR قبل الـtonemapping فلا يتوهج إلا emissive قوي مثل LED؛ ضُبطت
بلقطات `qa-v8-fx/tune-t18/t22/t26` لأن 1.25-1.8 غسلت المكتبة المضيئة) ←
OutputPass ← WarmGradeShader (ShaderPass محلي: تشبع 1.05، تباين 1.025،
دفء خفيف (warmth 0.7))`.

- الـrender target: HalfFloat + `samples: 4` على WebGL2 تعويضًا عن MSAA
  الكانفس الذي يضيع عند الرسم لـrender target.
- الـcomposer يُبنى كسولًا عند أول تفعيل فعلي وبعد تحميل موديل؛ عند
  الإيقاف يُرسم المشهد مباشرة بالمسار الأصلي.
- pixelRatio المؤثرات = `min(renderer PR, 1.75)`.

## مفتاح الجودة (auto)

المؤثرات تعمل تلقائيًا إلا إذا: أصغر بُعد للشاشة < 560px (موبايل)، أو
`navigator.deviceMemory <= 2`، أو `connection.saveData`، أو
`hardwareConcurrency <= 4` مع نافذة أضيق من 1100px. عمق الميدان لا يعمل
تلقائيًا أبدًا (اختياري فقط، وداخل الشقة فقط حتى لا يطمس كروت الأبعاد في
المنظر العلوي).

فرض/فحص من QA: `__qa.setFx('on'|'off'|'auto')`، `__qa.setDof(bool)`،
`__qa.fxState()` (الحالة والسبب والمعاملات)، و`__qa.fx` للوصول للـpasses
نفسها للضبط.

## الأداء والتحقق

لقطات قبل/بعد والسجلات في `qa-v8-fx/` بالمشروع (سكربت `qa-v8-fx.mjs`
+ `qa-v8-fx/qa-supp.mjs` + `qa-v8-fx/qa-floors35.mjs`). SwiftShader
برمجي وغير ممثل لأداء موبايل/ديسكتوب حقيقي، والجهاز كان تحت حمل متوازٍ
(Blender bake) فالأرقام صاخبة — للمقارنة النسبية فقط:

- ديسكتوب 1180×820، PR0.5، ظلال مطفأة، زاوية الكنبة، وسيط متداخل
  (off/on/dof بالتناوب): off ‏291ms، on ‏270ms، on+dof ‏322ms — فرق
  Bloom+Grade داخل ضجيج القياس لأن رسم المشهد نفسه (~2.2k draw call)
  يهيمن في SwiftShader؛ لا يُدَّعى أن المؤثرات مجانية على GPU حقيقي.
- موبايل محاكى 390×844، PR0.5، باب الصالة، وسيط 3: off ‏67ms،
  on قسري ‏93ms (+39%)، on+dof ‏180ms (~1.9× الـon و2.7× الـoff).
- ديسكتوب تسلسلي قبلها: off ‏284، on ‏112، on+dof ‏275ms (حمل الجهاز
  تغيّر بين القياسات؛ اتجاه DOF الأثقل ثابت في كل القياسات).
- لذلك Bokeh اختياري مطفأ افتراضيًا: يعيد رسم العمق للمشهد كله +
  41 عيّنة/بكسل، وفعّال بصريًا في `qa-v8-fx/sofa-fx-on-dof.png`
  (مقدمة ضبابية/خلفية أنعم) لكنه أثقل مؤثر بفارق واضح.
- QA: ‏11/12 في التشغيل الرئيسي (الفشل سباق في سكربت QA تخطى
  floor3/floor5، أُصلح الانتظار وأُثبت الدوران في `run-floors35.log`)،
  صفر أخطاء كونسول ديسكتوب وموبايل، عين 1.60م، مشي، كروت أبعاد،
  وكل الأدوار السبعة دخلت المنظر العلوي بالمؤثرات مفعّلة.
