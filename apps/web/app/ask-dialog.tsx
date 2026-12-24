"use client";

import { useEffect, useState } from "react";
import { X } from "lucide-react";
import { ModalLayer } from "@/app/forms/modal-layer";
import { useLanguage } from "@/lib/i18n";

/**
 * The question window of the app, in place of the browser's own confirm and prompt: those carry the site address,
 * have buttons in the language of the browser and look like no other window here.
 */
type Field = { label: string; value?: string; minimum?: number };
type Question = { title: string; note?: string; action: string; danger?: boolean; fields: Field[]; answer: (values: string[] | null) => void };

let open: ((question: Question) => void) | null = null;
const ask = (question: Omit<Question, "answer">) => new Promise<string[] | null>((answer) => {
  if (open) open({ ...question, answer }); else answer(null);
});

export const askConfirm = async (question: { title: string; note?: string; action: string; danger?: boolean }) => Boolean(await ask({ ...question, fields: [] }));
/** The trimmed answers, or null when the user goes back. */
export const askText = ask;

export function AskDialog() {
  const [question, setQuestion] = useState<Question | null>(null);
  useEffect(() => {
    open = setQuestion;
    return () => { open = null; };
  }, []);
  if (!question) return null;
  return <AskWindow key={question.title} question={question} answer={(values) => { setQuestion(null); question.answer(values); }} />;
}

function AskWindow({ question, answer }: { question: Question; answer: (values: string[] | null) => void }) {
  const { text } = useLanguage();
  const [values, setValues] = useState(question.fields.map((field) => field.value ?? ""));
  const missing = question.fields.flatMap(({ label, minimum = 0 }, index) => values[index].trim().length >= minimum ? []
    : [minimum > 1 ? text(`${label} (at least ${minimum} characters)`, `${label} (minstens ${minimum} tekens)`) : label]);
  const send = () => { if (!missing.length) answer(values.map((value) => value.trim())); };
  return (
    <ModalLayer>
      <div className="modal-backdrop" onMouseDown={(event) => event.target === event.currentTarget && answer(null)}>
        <section className="modal ask-dialog" role={question.fields.length ? "dialog" : "alertdialog"} aria-modal="true" aria-labelledby="ask-dialog-title" aria-describedby={question.note ? "ask-dialog-note" : undefined}>
          <header className="modal-header">
            <div>
              <h2 id="ask-dialog-title">{question.title}</h2>
              {question.note ? <p id="ask-dialog-note">{question.note}</p> : null}
            </div>
            <button className="modal-close" type="button" onClick={() => answer(null)} aria-label={text("Close", "Sluiten")}><X size={18} /></button>
          </header>
          {question.fields.length ? (
            <form className="modal-body" onSubmit={(event) => { event.preventDefault(); event.stopPropagation(); send(); }}>
              {question.fields.map((field, index) => (
                <label className="form-field" key={field.label}>
                  <span>{field.label}{field.minimum ? " *" : ""}</span>
                  <input data-autofocus={index === 0 ? "" : undefined} value={values[index]} onChange={(event) => setValues(values.map((value, at) => at === index ? event.target.value : value))} />
                </label>
              ))}
              {missing.length ? <small className="confirm-needs">{text("Still needed", "Nog nodig")}: {missing.join(" · ")}</small> : null}
              {/* Enter sends a form with more than one field only when it has a submit button of its own. */}
              <button type="submit" hidden />
            </form>
          ) : null}
          <footer className="modal-actions">
            <button className="ui-button ui-button--quiet ui-button--md" type="button" data-autofocus={question.fields.length ? undefined : ""} onClick={() => answer(null)}><X size={15} aria-hidden="true" /> {text("Cancel", "Annuleren")}</button>
            <button className={`ui-button ${question.danger ? "ui-button--danger" : "ui-button--primary"} ui-button--md`} type="button" disabled={missing.length > 0} onClick={send}>{question.action}</button>
          </footer>
        </section>
      </div>
    </ModalLayer>
  );
}
