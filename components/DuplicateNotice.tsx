import type { Pin } from "@/lib/types";

interface Props {
  pin: Pin;
  onOpen: (id: string) => void;
}

/** Eklenmek istenen yer listede zaten varsa uyarı; kullanıcı isterse yine de ekleyebilir. */
export default function DuplicateNotice({ pin, onOpen }: Props) {
  return (
    <div className="msc-dup" role="status">
      <span>
        <strong>{pin.name}</strong> zaten listende ({pin.status === "visited" ? "Gittim" : "Gitmek istiyorum"}).
      </span>
      <button type="button" className="link" onClick={() => onOpen(pin.id)}>
        Pini aç
      </button>
      <small className="muted">Aşağıdan yine de ikinci kez ekleyebilirsin.</small>
    </div>
  );
}
