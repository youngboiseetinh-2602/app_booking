import { PasswordHasher } from '@nestjs/authentication';
import { Repository } from 'typeorm';
import { Role } from '../../common/enums/role.enum';
import { UserStatus } from '../../common/enums/user-status.enum';
import { Hotel } from '../../hotels/entities/hotel.entity';
import { User } from '../../users/entities/user.entity';

export const DEMO_SEED_PASSWORD: string = 'Demo@123456';

interface UserSeedData {
  username: string;
  email: string;
  fullName: string;
  role: Role;
}

const users: readonly UserSeedData[] = [
  {
    username: 'admin_demo',
    email: 'admin_demo@example.com',
    fullName: 'Quản trị viên Demo',
    role: Role.ADMIN,
  },
  {
    username: 'customer_demo',
    email: 'customer_demo@example.com',
    fullName: 'Khách hàng Demo',
    role: Role.CUSTOMER,
  },
  {
    username: 'manager_demo',
    email: 'manager_demo@example.com',
    fullName: 'Quản lý Aurora Demo',
    role: Role.MANAGER,
  },
  {
    username: 'staff_demo',
    email: 'staff_demo@example.com',
    fullName: 'Nhân viên Aurora Demo',
    role: Role.STAFF,
  },
];

export async function seedUsers(
  repository: Repository<User>,
  hotels: readonly Hotel[],
  password: string,
  passwordHasher: PasswordHasher,
): Promise<User[]> {
  const hotel: Hotel | undefined = hotels.find(
    (item: Hotel): boolean =>
      item.name === 'The Aurora Hotel' && item.city === 'Hà Nội',
  );
  if (hotel === undefined) {
    throw new Error(
      'Không tìm thấy The Aurora Hotel tại Hà Nội để seed nhân sự.',
    );
  }

  const result: User[] = [];
  for (const data of users) {
    let hotelId: string | null = null;
    if (data.role === Role.STAFF || data.role === Role.MANAGER) {
      hotelId = hotel.id;
    }

    const existing: User | null = await repository.findOneBy({
      username: data.username,
    });
    if (existing !== null) {
      // Không đổi mật khẩu, trạng thái hoặc quyền của tài khoản đã tồn tại.
      if (existing.role !== data.role || existing.hotelId !== hotelId) {
        throw new Error(
          `Tài khoản ${data.username} đã tồn tại với vai trò hoặc khách sạn khác. Seed không thay đổi tài khoản này.`,
        );
      }
      result.push(existing);
      continue;
    }

    const emailExists: boolean = await repository.exists({
      where: { email: data.email },
    });
    if (emailExists) {
      throw new Error(
        `Email ${data.email} đã được dùng bởi tài khoản khác. Seed không ghi đè tài khoản.`,
      );
    }

    const user: User = repository.create({});
    user.username = data.username;
    user.email = data.email;
    user.fullName = data.fullName;
    user.passwordHash = await passwordHasher.hash(password);
    user.phone = null;
    user.role = data.role;
    user.status = UserStatus.ACTIVE;
    user.hotelId = hotelId;
    const saved: User = await repository.save(user);
    result.push(saved);
  }
  return result;
}
