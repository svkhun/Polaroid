import { useEffect, useRef, type ReactNode } from "react";
import { X } from "lucide-react";
export function Logo() {
  return (
    <span className="brand">
      half <i>/</i> half<span>.</span>
    </span>
  );
}
export function Heart() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 72 65"
      fill="none"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="heart"
    >
      <path
        strokeWidth="3.9"
        d="M38 58C29 42 3 28 7 12 10 0 26 7 34 28 35 12 50 -1 59 6 74 19 52 44 35 60"
      />
      <path
        strokeWidth="1.6"
        d="M39 59C19 32 3 23 11 9 16 2 27 13 31 24M37 60C48 45 71 23 60 9"
      />
    </svg>
  );
}
export function Dialog({
  title,
  close,
  children,
}: {
  title: string;
  close: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = ref.current!;
    el.showModal();
    return () => el.close();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-label={title}
      onCancel={close}
      onClick={(e) => {
        if (e.target === e.currentTarget) close();
      }}
    >
      <div className="inside">
        <button className="round dismiss" onClick={close} aria-label="Close">
          <X />
        </button>
        <h2>{title}</h2>
        {children}
      </div>
    </dialog>
  );
}
export function Privacy() {
  return (
    <>
      <p>
        Send the invitation only to someone you trust. The first guest to use it
        holds the right seat in that tab. Entry lasts two hours. Closing a tab
        can lose your seat.
      </p>
      <p>
        Live video and captured halves pass through LiveKit to the other person.
        There’s no microphone, recording or photo archive here. This isn’t
        end-to-end encrypted. Your partner can save the pictures.
      </p>
      <p>
        Seat and request-limit records expire automatically. We keep your pass
        in this tab’s session storage. Leaving stops your camera and clears your
        local session.
      </p>
    </>
  );
}
