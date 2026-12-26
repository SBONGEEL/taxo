/** **أجهزةُ الكاشير** — أين كلُّ جهاز، وأيعمل، وتسليمُه لمتجرٍ برمز ربطٍ يظهر مرّةً واحدة. */

import { useState } from "react";
import { useNavigate } from "react-router-dom";

import type { CashierDevice, CashierDeviceCode, CashierTermsPatch } from "@/api/delivery-types";
import { addCashierDevice, assignCashierDevice, getStore, listCashierDevices, listStores, setCashierStatus, setCashierTerms } from "@/api/endpoints";
import type { CountryCode } from "@/api/types";
import { useCountry } from "@/lib/country";
import { refreshDeliveryAttention } from "@/lib/delivery-attention";
import { currencyLabel, sinceNow } from "@/lib/format";
import { USERS_MANAGE, useActsAsOwner, useHolds } from "@/lib/permissions";
import { Area, Btn, Chip, Empty, Input, Modal, N, Note, Opt, Page, Pills, Tbl, Wait, tell, useAct, useLoad, written } from "./kit";
import { printer } from "./Stores";
import { AGREEMENTS, DEVICE_ENDS, agreement, deviceFace } from "./words";

type Show = "assigned" | "stock" | "gone";
const isIn: Record<Show, (device: CashierDevice) => boolean> = {
  assigned: (device) => device.status === "assigned",
  stock: (device) => device.status === "in_stock" || device.status === "returned",
  gone: (device) => device.status === "lost" || device.status === "revoked",
};

export function CashierDevicesScreen() {
  const { country } = useCountry();
  const go = useNavigate();
  const mayManage = useHolds(USERS_MANAGE) === true;
  const owner = useActsAsOwner();
  const [show, setShow] = useState<Show>("assigned");
  const [ask, setAsk] = useState<{ kind: "give" | "add" } | { kind: "back" | "code" | "terms"; device: CashierDevice } | null>(null);
  const list = useLoad(() => listCashierDevices(country), [country], 30);
  const all = list.data ?? [];
  const count = (key: Show) => all.filter(isIn[key]).length;
  const rows = all.filter(isIn[show]);
  const silent = all.filter((device) => device.status === "assigned" && device.is_silent);
  const reload = () => {
    void list.reload();
    void refreshDeliveryAttention(country);
  };
  const close = () => {
    setAsk(null);
    reload();
  };
  return (
    <Page
      title="أجهزة الكاشير"
      sub="ما عند المتاجر وما في المخزن"
      actions={
        mayManage ? (
          <>
            <Btn onClick={() => setAsk({ kind: "add" })}>أضف إلى المخزن</Btn>
            <Btn kind="pr" icon="add" onClick={() => setAsk({ kind: "give" })}>
              سلّم جهازاً
            </Btn>
          </>
        ) : undefined
      }
    >
      {silent.map((device) => (
        <Note
          key={device.id}
          tone="no"
          icon="wifi_off"
          action={
            <Btn small onClick={() => go(`/delivery/stores/${device.merchant_id}`)}>
              افتح المتجر
            </Btn>
          }
        >
          الجهاز <N>{device.serial}</N> عند {device.merchant_name} صامت{device.last_seen_at ? ` ${sinceNow(device.last_seen_at)}` : ""}. الطلبات تصل المتجر على
          الهاتف.
        </Note>
      ))}
      {!list.data ? (
        <Wait error={list.error} retry={() => void list.reload()} />
      ) : all.length === 0 ? (
        <Empty title="لا أجهزة بعد" hint="أضف جهازاً إلى المخزن، ثم سلّمه لمتجر" />
      ) : (
        <>
          <Pills
            value={show}
            onPick={setShow}
            options={[
              { key: "assigned", label: "عند المتاجر", count: count("assigned") },
              { key: "stock", label: "في المخزن", count: count("stock") },
              { key: "gone", label: "خارج الخدمة", count: count("gone") },
            ]}
          />
          {rows.length === 0 ? (
            <Empty title="لا أجهزة هنا" />
          ) : show === "assigned" ? (
            <Tbl
              head={["الجهاز", "المتجر", "الاتفاق", "الحال", "آخر اتصال", "الطابعة", ""]}
              rows={rows.map((device) => {
                const face = deviceFace(device);
                return {
                  key: device.id,
                  cells: [
                    <span key="s">
                      <b>
                        <N>{device.serial}</N>
                      </b>
                      <small className="s">{device.model}</small>
                    </span>,
                    device.merchant_name ?? "—",
                    owner ? (
                      <Btn key="t" kind="gh" small onClick={() => setAsk({ kind: "terms", device })}>
                        {agreement(device.terms)}
                      </Btn>
                    ) : (
                      agreement(device.terms)
                    ),
                    <Chip key="f" tone={face.tone} icon={face.icon}>
                      {face.label}
                    </Chip>,
                    device.last_seen_at ? sinceNow(device.last_seen_at) : "لم يتّصل بعد",
                    printer(device.printer_ok),
                    mayManage ? (
                      <span key="b" className="mf">
                        {device.is_paired ? null : (
                          <Btn small onClick={() => setAsk({ kind: "code", device })}>
                            رمز جديد
                          </Btn>
                        )}
                        <Btn small onClick={() => setAsk({ kind: "back", device })}>
                          استرجع
                        </Btn>
                      </span>
                    ) : (
                      ""
                    ),
                  ],
                };
              })}
            />
          ) : (
            <Tbl
              head={["الجهاز", "النوع", "الحال", ""]}
              rows={rows.map((device) => ({
                key: device.id,
                cells: [
                  <b key="s">
                    <N>{device.serial}</N>
                  </b>,
                  device.model,
                  <Chip key="f">{deviceFace(device).label}</Chip>,
                  mayManage ? (
                    <Btn key="b" small onClick={() => setAsk({ kind: "back", device })}>
                      غيّر الحال
                    </Btn>
                  ) : (
                    ""
                  ),
                ],
              }))}
            />
          )}
        </>
      )}
      {ask?.kind === "add" ? <AddDevice country={country} onClose={close} /> : null}
      {ask?.kind === "give" ? <Give country={country} stock={all.filter(isIn.stock)} owner={owner} onClose={close} /> : null}
      {ask?.kind === "code" ? <NewCode device={ask.device} onClose={close} /> : null}
      {ask?.kind === "back" ? <TakeBack device={ask.device} onClose={close} /> : null}
      {ask?.kind === "terms" ? <Terms device={ask.device} onClose={close} /> : null}
    </Page>
  );
}

function Failed({ error }: { error: string | null }) {
  return error ? (
    <Note tone="no" icon="error">
      {error}
    </Note>
  ) : null;
}

function AddDevice({ country, onClose }: { country: CountryCode; onClose: () => void }) {
  const [serial, setSerial] = useState("");
  const [model, setModel] = useState("");
  const { busy, error, act } = useAct();
  const ready = serial.trim().length > 3 && model.trim().length > 0;
  return (
    <Modal title="أضف جهازاً إلى المخزن" onClose={onClose}>
      <div className="half">
        <Input label="الرقم على الجهاز" value={serial} onChange={setSerial} numeric />
        <Input label="النوع" value={model} onChange={setModel} />
      </div>
      <Failed error={error} />
      <div className="mf">
        <Btn onClick={onClose}>رجوع</Btn>
        <Btn
          kind="pr"
          disabled={!ready}
          busy={busy}
          onClick={() =>
            void act(async () => {
              await addCashierDevice(country, serial.trim(), model.trim());
              tell("صار الجهاز في المخزن");
              onClose();
            })
          }
        >
          {ready ? "أضفه" : "اكتب الرقم والنوع"}
        </Btn>
      </div>
    </Modal>
  );
}

function Code({ device, onClose }: { device: CashierDeviceCode; onClose: () => void }) {
  return (
    <Modal title={`رمز الربط لمتجر ${device.merchant_name ?? ""}`} onClose={onClose}>
      <div className="code">
        <span>{device.pair_code.slice(0, 4)}</span>
        <span>{device.pair_code.slice(4)}</span>
      </div>
      <Note tone="wa" icon="schedule">
        يُكتب على الجهاز مرة واحدة، وينتهي {new Date(device.pair_expires_at).getTime() - Date.now() > 3_000_000 ? "بعد ساعة" : "قريباً"}. لن يظهر هنا ثانية.
      </Note>
      <Btn kind="pr" wide onClick={onClose}>
        تمّ
      </Btn>
    </Modal>
  );
}

function Give({ country, stock, owner, onClose }: { country: CountryCode; stock: CashierDevice[]; owner: boolean; onClose: () => void }) {
  const [device, setDevice] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [store, setStore] = useState<string | null>(null);
  const [branch, setBranch] = useState<string | null>(null);
  const [terms, setTerms] = useState<string | null>(null);
  const [given, setGiven] = useState<CashierDeviceCode | null>(null);
  const { busy, error, act } = useAct();
  const stores = useLoad(() => listStores(country, { status: "active" }), [country]);
  const file = useLoad(async () => (store ? getStore(store) : null), [store]);
  const named = search.trim();
  const found = (stores.data?.rows ?? []).filter((one) => !named || one.name.includes(named)).slice(0, 5);
  const branches = file.data?.branches ?? [];
  const at = branch ?? (branches.length === 1 ? branches[0].id : null);
  if (given) return <Code device={given} onClose={onClose} />;
  const label = !device ? "اختر الجهاز" : !store ? "اختر المتجر" : !at ? "اختر الفرع" : owner && !terms ? "اختر الاتفاق" : "أظهر رمز الربط";
  const ready = device !== null && at !== null && (!owner || terms !== null);
  return (
    <Modal title="سلّم جهازاً" onClose={onClose}>
      <div>
        <span className="fl">الجهاز</span>
        {stock.length ? (
          <div className="ops c2 k2">
            {stock.map((one) => (
              <Opt key={one.id} on={device === one.id} onPick={() => setDevice(one.id)} title={<N>{one.serial}</N>} small={one.model} />
            ))}
          </div>
        ) : (
          <Note icon="point_of_sale">لا جهاز في المخزن. أضفه أوّلاً.</Note>
        )}
      </div>
      <Input label="المتجر" value={search} onChange={setSearch} placeholder="ابحث باسمه" />
      <div className="ops">
        {found.map((one) => (
          <Opt
            key={one.id}
            on={store === one.id}
            onPick={() => {
              setStore(one.id);
              setBranch(null);
            }}
            title={one.name}
          />
        ))}
        {stores.data && !found.length ? <Note>لا متجر معتمد بهذا الاسم.</Note> : null}
      </div>
      {branches.length > 1 ? (
        <div>
          <span className="fl">الفرع</span>
          <div className="ops c2">
            {branches.map((one) => (
              <Opt key={one.id} on={at === one.id} onPick={() => setBranch(one.id)} title={one.name} />
            ))}
          </div>
        </div>
      ) : null}
      {owner ? (
        <div>
          <span className="fl">الاتفاق</span>
          <div className="ops c2 k2">
            {AGREEMENTS.map((one) => (
              <Opt key={one.key} on={terms === one.key} onPick={() => setTerms(one.key)} title={one.label} />
            ))}
          </div>
        </div>
      ) : (
        <Note icon="lock">الاتفاق مع المتجر يسجّله المالك.</Note>
      )}
      <Failed error={error} />
      <div className="mf">
        <Btn onClick={onClose}>رجوع</Btn>
        <Btn
          kind="pr"
          disabled={!ready}
          busy={busy}
          onClick={() =>
            void act(async () => {
              if (!device || !at) return;
              if (terms) await setCashierTerms(device, { terms });
              setGiven(await assignCashierDevice(device, at));
            })
          }
        >
          {label}
        </Btn>
      </div>
    </Modal>
  );
}

/** الرمزُ ضاع أو انتهى قبل أن يُكتب — رمزٌ جديدٌ للفرع نفسِه، والقديمُ يسقط */
function NewCode({ device, onClose }: { device: CashierDevice; onClose: () => void }) {
  const [given, setGiven] = useState<CashierDeviceCode | null>(null);
  const { busy, error, act } = useAct();
  if (given) return <Code device={given} onClose={onClose} />;
  return (
    <Modal title="رمز ربط جديد" onClose={onClose}>
      <Note>
        الجهاز <N>{device.serial}</N> عند {device.merchant_name}. الرمز السابق يتوقّف.
      </Note>
      <Failed error={error} />
      <div className="mf">
        <Btn onClick={onClose}>رجوع</Btn>
        <Btn
          kind="pr"
          busy={busy}
          onClick={() => void act(async () => (device.branch_id ? setGiven(await assignCashierDevice(device.id, device.branch_id)) : undefined))}
        >
          أظهر الرمز
        </Btn>
      </div>
    </Modal>
  );
}

function TakeBack({ device, onClose }: { device: CashierDevice; onClose: () => void }) {
  const [status, setStatus] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const { busy, error, act } = useAct();
  const held = device.status === "assigned";
  return (
    <Modal
      title={
        <>
          {held ? "استرجع الجهاز" : "غيّر حال الجهاز"} <N>{device.serial}</N>
        </>
      }
      onClose={onClose}
    >
      <div className="ops c2">
        {DEVICE_ENDS.filter((one) => one.key !== device.status).map((one) => (
          <Opt key={one.key} on={status === one.key} onPick={() => setStatus(one.key)} title={one.label} />
        ))}
      </div>
      <Area value={note} onChange={setNote} label="السبب" placeholder="ماذا حدث؟ يراه المشرفون" />
      {held ? <Note icon="smartphone">يتوقّف الجهاز فوراً، وتبقى الطلبات تصل المتجر على هاتفه.</Note> : null}
      <Failed error={error} />
      <div className="mf">
        <Btn onClick={onClose}>رجوع</Btn>
        <Btn
          kind="pr"
          disabled={!status || !written(note)}
          busy={busy}
          onClick={() =>
            void act(async () => {
              if (!status) return;
              await setCashierStatus(device.id, status, note.trim());
              tell(held ? "لم يعد الجهاز عند المتجر" : "تغيّر حال الجهاز");
              onClose();
            })
          }
        >
          {!status ? "اختر الحال" : !written(note) ? "اكتب السبب" : "احفظ"}
        </Btn>
      </div>
    </Modal>
  );
}

/** اتفاقُ الجهاز — **تسجيلٌ لا خصم**: لا يُسحب منه مالٌ وحدَه */
function Terms({ device, onClose }: { device: CashierDevice; onClose: () => void }) {
  const [terms, setTerms] = useState(device.terms);
  const [deposit, setDeposit] = useState(device.deposit_amount ?? "");
  const [monthly, setMonthly] = useState(device.monthly_fee ?? "");
  const [note, setNote] = useState(device.terms_note ?? "");
  const { busy, error, act } = useAct();
  const unit = currencyLabel(device.currency);
  const save = () =>
    act(async () => {
      const patch: CashierTermsPatch = { deposit_amount: deposit || null, monthly_fee: monthly || null, terms_note: note.trim() || null };
      if (terms) patch.terms = terms;
      await setCashierTerms(device.id, patch);
      tell("حُفظ الاتفاق");
      onClose();
    });
  return (
    <Modal
      title={
        <>
          اتفاق الجهاز <N>{device.serial}</N>
        </>
      }
      onClose={onClose}
    >
      <div className="ops c2 k2">
        {AGREEMENTS.map((one) => (
          <Opt key={one.key} on={terms === one.key} onPick={() => setTerms(one.key)} title={one.label} />
        ))}
      </div>
      <div className="half">
        <Input label="الأمانة" value={deposit} onChange={setDeposit} unit={unit} numeric />
        <Input label="كل شهر" value={monthly} onChange={setMonthly} unit={unit} numeric />
      </div>
      <Area value={note} onChange={setNote} label="ملاحظة الاتفاق" placeholder="ملاحظة، مثل مدّة الاتفاق" />
      <Note>يُسجَّل للرجوع إليه، ولا يُخصم من المتجر شيء وحده.</Note>
      <Failed error={error} />
      <div className="mf">
        <Btn onClick={onClose}>رجوع</Btn>
        <Btn kind="pr" busy={busy} onClick={() => void save()}>
          احفظ
        </Btn>
      </div>
    </Modal>
  );
}
