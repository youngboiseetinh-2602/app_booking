import { Policy } from '@nestjs/authorization';
import type { AuthenticatedUser } from '../../auth/interfaces/authenticated-user.interface';
import { Role } from '../../common/enums/role.enum';

@Policy()
export class HotelsPolicy {
  createHotel(user: AuthenticatedUser | null): boolean {
    if (user === null) {
      return false;
    }
    return user.role === Role.ADMIN;
  }

  updateStatus(user: AuthenticatedUser | null): boolean {
    if (user === null) {
      return false;
    }
    if (user.role === Role.ADMIN) {
      return true;
    }
    return user.role === Role.MANAGER && user.hotelId !== null;
  }
}
