import { CreateHotelUserForm } from '../users/CreateHotelUserForm';
import { createStaff } from './api';

export function CreateStaffForm({ token, saved, cancel }: { token: string; saved: (message: string) => void; cancel: () => void }) {
  return <CreateHotelUserForm role="STAFF" description="Tài khoản mới sẽ là STAFF, hoạt động và thuộc khách sạn bạn quản lý."
    create={(input, signal) => createStaff(input, token, signal)} saved={saved} cancel={cancel} />;
}
