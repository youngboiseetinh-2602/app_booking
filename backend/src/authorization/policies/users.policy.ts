import { Policy } from '@nestjs/authorization';
import type { AuthenticatedUser } from '../../auth/interfaces/authenticated-user.interface';
import { Role } from '../../common/enums/role.enum';

@Policy()
export class UsersPolicy {
  updateUserStatusByAdmin(user: AuthenticatedUser | null): boolean {
    if (user === null) {
      return false;
    }
    return user.role === Role.ADMIN;
  }

  updateStaffStatus(user: AuthenticatedUser | null): boolean {
    if (user === null) {
      return false;
    }
    return user.role === Role.MANAGER && user.hotelId !== null;
  }

  getHotelStaff(user: AuthenticatedUser | null): boolean {
    if (user === null) {
      return false;
    }
    return user.role === Role.MANAGER && user.hotelId !== null;
  }

  getAllUsers(user: AuthenticatedUser | null): boolean {
    if (user === null) {
      return false;
    }
    return user.role === Role.ADMIN;
  }

  createManager(user: AuthenticatedUser | null): boolean {
    if (user === null) {
      return false;
    }

    return user.role === Role.ADMIN;
  }

  createStaff(user: AuthenticatedUser | null): boolean {
    if (user === null) {
      return false;
    }

    return user.role === Role.MANAGER && user.hotelId !== null;
  }
}
