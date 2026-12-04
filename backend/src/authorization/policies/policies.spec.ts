import type { AuthenticatedUser } from '../../auth/interfaces/authenticated-user.interface';
import { Role } from '../../common/enums/role.enum';
import { BookingsPolicy } from './bookings.policy';
import { HotelsPolicy } from './hotels.policy';
import { ReportsPolicy } from './reports.policy';
import { RoomTypesPolicy } from './room-types.policy';
import { RoomsPolicy } from './rooms.policy';
import { UsersPolicy } from './users.policy';

interface Permission {
  action: string;
  check: (user: AuthenticatedUser | null) => boolean;
}

interface PermissionScenario {
  name: string;
  user: AuthenticatedUser | null;
  allowed: string[];
}

function account(role: Role, hotelId: string | null): AuthenticatedUser {
  return { id: 'account-id', username: 'test-account', role, hotelId };
}

describe('Role permissions and hotel assignment', (): void => {
  const bookings = new BookingsPolicy();
  const hotels = new HotelsPolicy();
  const reports = new ReportsPolicy();
  const roomTypes = new RoomTypesPolicy();
  const rooms = new RoomsPolicy();
  const users = new UsersPolicy();
  const permissions: Permission[] = [
    { action: 'booking.create', check: (user) => bookings.createBooking(user) },
    {
      action: 'booking.list',
      check: (user) => bookings.getHotelBookings(user),
    },
    { action: 'booking.decide', check: (user) => bookings.updateStatus(user) },
    { action: 'hotel.create', check: (user) => hotels.createHotel(user) },
    { action: 'hotel.update', check: (user) => hotels.updateStatus(user) },
    { action: 'report.read', check: (user) => reports.getBookingReport(user) },
    {
      action: 'roomType.create',
      check: (user) => roomTypes.createRoomType(user),
    },
    {
      action: 'roomType.update',
      check: (user) => roomTypes.updateRoomType(user),
    },
    { action: 'room.create', check: (user) => rooms.createRooms(user) },
    { action: 'room.update', check: (user) => rooms.updateStatus(user) },
    { action: 'user.list', check: (user) => users.getAllUsers(user) },
    {
      action: 'user.updateStatus',
      check: (user) => users.updateUserStatusByAdmin(user),
    },
    { action: 'manager.create', check: (user) => users.createManager(user) },
    { action: 'staff.list', check: (user) => users.getHotelStaff(user) },
    { action: 'staff.create', check: (user) => users.createStaff(user) },
    {
      action: 'staff.updateStatus',
      check: (user) => users.updateStaffStatus(user),
    },
  ];
  const managerPermissions: string[] = [
    'booking.create',
    'hotel.update',
    'report.read',
    'roomType.create',
    'roomType.update',
    'room.create',
    'room.update',
    'staff.list',
    'staff.create',
    'staff.updateStatus',
  ];
  const adminPermissions: string[] = [
    'booking.create',
    'hotel.create',
    'hotel.update',
    'report.read',
    'user.list',
    'user.updateStatus',
    'manager.create',
  ];
  const scenarios: PermissionScenario[] = [
    { name: 'guest', user: null, allowed: [] },
    {
      name: 'customer',
      user: account(Role.CUSTOMER, null),
      allowed: ['booking.create'],
    },
    {
      name: 'customer with a hotel ID gains no staff permissions',
      user: account(Role.CUSTOMER, 'hotel-id'),
      allowed: ['booking.create'],
    },
    {
      name: 'unassigned staff',
      user: account(Role.STAFF, null),
      allowed: ['booking.create'],
    },
    {
      name: 'assigned staff',
      user: account(Role.STAFF, 'hotel-id'),
      allowed: [
        'booking.create',
        'booking.list',
        'booking.decide',
        'room.update',
      ],
    },
    {
      name: 'unassigned manager',
      user: account(Role.MANAGER, null),
      allowed: ['booking.create'],
    },
    {
      name: 'assigned manager',
      user: account(Role.MANAGER, 'hotel-id'),
      allowed: managerPermissions,
    },
    {
      name: 'admin',
      user: account(Role.ADMIN, null),
      allowed: adminPermissions,
    },
    {
      name: 'admin with a hotel ID gains no staff permissions',
      user: account(Role.ADMIN, 'hotel-id'),
      allowed: adminPermissions,
    },
  ];

  describe.each(scenarios)('$name', (scenario: PermissionScenario): void => {
    it.each(permissions)(
      '$action respects the access matrix',
      (permission: Permission): void => {
        expect(permission.check(scenario.user)).toBe(
          scenario.allowed.includes(permission.action),
        );
      },
    );
  });
});
