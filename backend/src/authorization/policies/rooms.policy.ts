import { Policy } from '@nestjs/authorization';
import type { AuthenticatedUser } from '../../auth/interfaces/authenticated-user.interface';
import { Role } from '../../common/enums/role.enum';

@Policy()
export class RoomsPolicy {
  createRooms(user: AuthenticatedUser | null): boolean {
    if (user === null) {
      return false;
    }
    return user.role === Role.MANAGER && user.hotelId !== null;
  }

  updateStatus(user: AuthenticatedUser | null): boolean {
    if (user === null) {
      return false;
    }
    if (user.hotelId === null) {
      return false;
    }
    return user.role === Role.STAFF || user.role === Role.MANAGER;
  }
}
