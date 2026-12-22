"use client";

import { useState } from "react";
import { Modal } from "@/components/ui/kit";
import { publicOrigin } from "@/lib/wishlist";

/** Як зберігати сайти через «Поділитися»: налаштувати треба один раз на кожному телефоні. */
export function ShareHelp({ onClose }: { onClose: () => void }) {
  const [phone, setPhone] = useState<"iphone" | "android">(() => (/android/i.test(navigator.userAgent) ? "android" : "iphone"));
  const [copied, setCopied] = useState(false);
  const link = `${publicOrigin(window.location.origin).replace(/\/+$/, "")}/finds#`;
  return (
    <Modal title="Зберігати через «Поділитися»" sub="Налаштувати треба один раз" width={480} className="sheet" onClose={onClose}
      footer={<button type="button" className="btn pri fn-save" onClick={onClose}>Готово</button>}>
      <div className="seg grid2" role="group" aria-label="Телефон">
        <button type="button" aria-pressed={phone === "iphone"} onClick={() => setPhone("iphone")}>iPhone, iPad</button>
        <button type="button" aria-pressed={phone === "android"} onClick={() => setPhone("android")}>Android</button>
      </div>
      {phone === "iphone" ? (
        <ol className="fn-steps">
          <li>Скопіюй адресу:
            <span className="fn-copy"><code>{link}</code>
              <button type="button" className="btn small" onClick={() => navigator.clipboard.writeText(link).then(() => setCopied(true), () => setCopied(false))}>{copied ? "Скопійовано" : "Копіювати"}</button></span></li>
          <li>Відкрий застосунок «Швидкі команди», натисни «+» і назви команду «У Простір».</li>
          <li>Додай дію, яка відкриває URL-адресу. У її поле встав скопійоване й одразу після «#», без пробілу, додай змінну «Вхідні дані».</li>
          <li>У деталях команди увімкни «Показувати в меню поширення».</li>
          <li>Тепер на будь-якому сайті: «Поділитися» → «У Простір».</li>
        </ol>
      ) : (
        <ol className="fn-steps">
          <li>Відкрий «Простір» у Chrome.</li>
          <li>У меню «⋮» натисни «Додати на головний екран», потім «Встановити».</li>
          <li>Тепер на будь-якому сайті: «Поділитися» → «Простір».</li>
        </ol>
      )}
    </Modal>
  );
}
