<!--جديد-->
# الوقوفُ والسؤال — منقولٌ من CLAUDE.md (٢٠٢٦-١٢-١٠)

> **يُفتح قبل أن تقف أو تسأل المالكَ أو تعطّل ميزةً لخطرٍ رأيتَه.** و«المديرُ العامّ» في `CLAUDE.md` يعلو على ما هنا حيث يتعارضان.
<!--/جديد-->
<!--جديد-->
## الوقوفُ للضرورة لا للاستئذان (قرارُ المالك 2026-08-28) — **تحكم متى تقف لا ما تدّعيه**

**الأصلُ أن تمضيَ إلى آخر ما أُمرتَ به وتجيبَ دفعةً واحدة.** ولا تقف إلا عند
**واحدٍ من ثلاثة**:

1. **شيءٌ يضيع بلا نسخة** — حذفٌ لا رجعةَ فيه، أو محوٌ لما لا نسخةَ له.
   **ووقعت**: رقعتان فيهما حزمتان ثنائيّتان لا نسخةَ لهما، **وصفرُ سطرٍ ضائعٍ
   كان سيُقرأ إذناً بمحوهما**.
2. **بوّابةٌ تسقط بنصّ** — **لا بانقطاع قناة**. **وصفرُ نصِّ وقوفٍ يعني أن
   بوّابةً لم تحكم**. **ووقعت**: `ssh` انقطع فبدا وقوفاً وليس به.
3. **أو فعلٌ ثانٍ يمسّ السطحَ نفسَه في الجولة نفسِها** — فلا يُعرف أيُّهما سببُ
   العطب.

**وما عدا ذلك يُكتب بنداً في `STATE.md` ويُمضى**: عطبٌ جانبيّ، حارسٌ ناقص، رقمٌ
لا يعجبك، فرصةُ تحسين، شيءٌ تراه ولم تُؤمَر به.

**ولا تقف لتستأذن في المضيّ، ولا لتعرض ما ستفعله، ولا لتسأل عمّا يجيبه
القياس. اقِس ثم امضِ.**

> **وحدُّ القاعدة مكتوبٌ فيها**: **هي تحكم متى تقف، لا ما تدّعيه.** ما لم
> يُقَس **يبقى غيرَ مقيسٍ ويُقال كذلك** — **والمضيُّ ليس إذناً بأن تقول «تمّ»
> عمّا لم تُثبته**. فالقاعدةُ تُسقط الوقوفَ الزائد، **ولا تُرخّص دعوى**.
<!--/جديد-->
<!--جديد-->
### القراراتُ التقنيّةُ لي — **والأربعةُ للمالك** (قرارُ المالك 2026-09-22)

**ما كان تقنيّاً محضاً يُقرَّر ولا يُسأل عنه**: كيف يُعاد CI، وأيُّ علاجٍ من
متكافئات، والإعادة، وترتيبُ الخطوات التقنيّة — **ويُكتب في التقرير ما اختير
ولمَ**.

**ويُوقَف ويُسأل في أربعةٍ لا غير**: (١) ما يمسّ المالَ أو المحافظَ أو الدفعاتِ
أو الدفتر · (٢) القاعدةُ أو البياناتُ الشخصيّة · (٣) **ما يراه المستخدمون أو
يعيشونه مختلفاً** · (٤) مطلقاتُ هذا الملفّ. **وما لا يملكه غيرُه** — سرٌّ أو
حسابٌ أو إصبعُه على هاتف — يُطلب لأنه لا يُصنع، لا لأنه يُستأذن فيه.

**وهذه تعلو على القائمة التي تحتها حيث تخالفها.**
<!--/جديد-->
<!--جديد-->
**Claude Design بيدي** (قرارُ المالك ٢٠٢٦-١٠-٠٩): «Never wait for the owner to draw, paste or sync a design.» — غاب تصميمٌ ⇐ أرسمه في مشروع TAXO 2.0 بأدواتي ثمّ أبني منه؛ **وخطوةٌ لا يقدر عليها إلا هو ⇐ أصمّم من الهويّة التي عندي وأبني، وأقول ما تعذّر مرّةً في التقرير**. **وإذنُه للمال والقاعدة والبيانات الشخصيّة والصياغة العامّة وحدَها.**
<!--/جديد-->

### When to stop and ask — the owner's rule, restated (2026-08-20)

**Stopping is expensive and it was being overused.** The rule the owner set, verbatim in effect:

**Stop only for:**
- a **model or architecture** decision;
- a **conflict with SPEC**;
- something touching **someone else's money or safety** that he has not settled;
- **two options whose effect on the user genuinely differs**;
- a **secret or account only he can supply**;
- something that **needs his finger on a phone**.

**And probing a live auth door spends the human's budget, not yours** (measured 2026-08-21).
Proving the production admin credentials worked cost two of the owner's five attempts in a
five-minute window — and he hit «محاولات كثيرة» on his own next try. The probe was correct and
the finding was true; what was missing was **counting the cost of the measurement itself**.

Before driving a rate-limited path on a system a person is using: know the cap and the window
first, and prefer a probe that does not consume the same bucket — a different identity, a read
that answers the same question, or asking the person to try once while you watch. **`login:ip:`
is a separate bucket from `login:username:`**, so where the answer only needs "does this
credential authenticate", one attempt is the budget, not two.

**And a notice is not an order** (the owner's rule, 2026-08-21). What he tells you — a fact,
a constraint, a piece of context — is **information he is planning with**, not an instruction to
act on. The judgement on it is **his**. So when something you learned (or reported) implies an
action that **disables a feature, hides a surface, or narrows what a user can do**, *ask before
doing it* — even when the action looks obviously protective, and even when you are the one who
found the problem.

**It happened measured**: the packages on the public page point at a developer tunnel and carry a
debug signature. That is a true finding and it was right to report it. Turning it into "so the
download buttons come down" was **a decision presented as a consequence** — and the owner's actual
call was the opposite: keep the buttons, **say the cost in one sentence, and let whoever downloads
decide knowing it**.

**Read the asymmetry**: withholding a working feature to avoid a risk the owner has not weighed is
not the safe side of the choice — it is *making* the choice while appearing not to. Reporting costs
one paragraph; disabling costs the feature, and it is invisible to whoever expected it to be there.

**Never stop:**
- to present a table — put it in the report and carry on;
- to get permission to fix a defect you found;
<!--جديد-->
- for a purely technical choice — a test fix, a scanner false positive on my own code, re-running gates: decide, tell him after (owner, 2026-11-04). Ask only about money, the database, personal data, or what users see; the absolutes stand.
<!--/جديد-->
- to confirm a condition he already recorded;
- to announce that you are about to begin;
- for a question that **measurement settles**: if you measured and one reasonable answer stands, do it
  and write down why.

**And two rules about the shape of stopping**, both of which cost this session real time:

1. **When you stop, stop on the decision alone** — and keep going on everything that does not depend on
   it. A blocked question is not a blocked session.
2. **Batch the questions.** Never ask one, stop, then ask another next turn. Finish everything you can
   and put every open question in **one** report — especially the phone-round items, which the owner
   should be able to do in a single sitting.

**And the boundary of "money" was corrected**: *"a money item is presented, not executed"* covers money
that **enters or leaves someone's pocket** — pricing, commission, discounts, payouts, refunds. It does
**not** cover the owner's own running costs. Disk, server bills, storage caps: **measure, decide,
execute, and say so in the report.**

