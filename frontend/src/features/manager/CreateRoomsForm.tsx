import { useEffect, useId, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { createRooms } from './api';
import { useManagerMutation } from './useManagerMutation';

export function CreateRoomsForm({ roomTypeId, typeName, token, saved, cancel }: { roomTypeId: string; typeName: string; token: string; saved: (message: string) => void; cancel: () => void }) {
  const id = useId();
  const inputs = useRef(new Map<number, HTMLInputElement>());
  const nextId = useRef(1);
  const pendingFocus = useRef<number | null>(0);
  const [rooms, setRooms] = useState([{ id: 0, name: '' }]);
  const [validation, setValidation] = useState<Record<number, string>>({});
  const mutation = useManagerMutation();
  useEffect(() => {
    if (pendingFocus.current !== null) {
      inputs.current.get(pendingFocus.current)?.focus();
      pendingFocus.current = null;
    }
  }, [rooms]);
  function addRoom(): void {
    const roomId = nextId.current++;
    pendingFocus.current = roomId;
    setRooms(current => [...current, { id: roomId, name: '' }]);
  }
  function removeRoom(roomId: number): void {
    const index = rooms.findIndex(room => room.id === roomId);
    pendingFocus.current = rooms[index + 1]?.id ?? rooms[index - 1]?.id ?? null;
    setRooms(current => current.filter(room => room.id !== roomId));
    setValidation({});
    mutation.clearError();
  }
  function submit(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    const names = rooms.map(room => room.name.trim());
    const problems: Record<number, string> = {};
    rooms.forEach((room, index) => {
      const name = names[index];
      if (!name) problems[room.id] = 'Vui lòng nhập tên phòng.';
      else if (name.length > 50) problems[room.id] = 'Mỗi tên phòng tối đa 50 ký tự.';
      else if (names.some((other, otherIndex) => otherIndex !== index && other === name)) problems[room.id] = 'Tên phòng bị trùng trong danh sách.';
    });
    setValidation(problems);
    const invalidRoom = rooms.find(room => problems[room.id]);
    if (invalidRoom) { inputs.current.get(invalidRoom.id)?.focus(); return; }
    void mutation.run(signal => createRooms(roomTypeId, names, token, signal), saved);
  }
  return <form className="manager-form review-form" aria-label="Tạo phòng" onSubmit={submit} noValidate aria-busy={mutation.busy}>
    <p id={`${id}-hint`} className="staff-description">Tạo phòng cho {typeName}. Mỗi ô là tên một phòng. Bấm “Tạo phòng” để thêm ô mới và “Xác nhận” để lưu danh sách. Tên phòng không được trùng trong khách sạn.</p>
    {mutation.error && <div className="feedback error" role="alert">{mutation.error}</div>}
    <fieldset className="review-form-fields" disabled={mutation.busy}>
      <ol className="manager-room-drafts" aria-label="Danh sách phòng cần tạo">
        {rooms.map((room, index) => {
          const inputId = `${id}-room-${room.id}`;
          const error = validation[room.id];
          return <li key={room.id} className="manager-room-draft">
            <div className="field">
              <label htmlFor={inputId}>Tên phòng {index + 1}</label>
              <input ref={element => { if (element) inputs.current.set(room.id, element); else inputs.current.delete(room.id); }} id={inputId} type="text" required value={room.name} placeholder="Ví dụ: 201" onChange={event => { setRooms(current => current.map(item => item.id === room.id ? { ...item, name: event.target.value } : item)); setValidation({}); mutation.clearError(); }} aria-invalid={error ? true : undefined} aria-describedby={`${id}-hint${error ? ` ${inputId}-error` : ''}`} />
              {error && <span id={`${inputId}-error`} className="field-message" role="alert">{error}</span>}
            </div>
            <button className="button button-outline" type="button" disabled={rooms.length === 1} aria-label={`Xóa phòng ${index + 1} khỏi danh sách`} onClick={() => removeRoom(room.id)}>Xóa</button>
          </li>;
        })}
      </ol>
      <button className="button button-outline" type="button" onClick={addRoom}>Tạo phòng</button>
      <div className="review-form-actions manager-room-draft-actions">
        <button className="button button-outline" type="button" onClick={cancel}>Hủy tạo phòng</button>
        <button className="button button-primary" type="submit">{mutation.busy ? 'Đang tạo…' : 'Xác nhận'}</button>
      </div>
    </fieldset>
  </form>;
}
