import { AuthenticationContext } from '@nestjs/authentication';
import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import {
  IsNull,
  Repository,
  type EntityManager,
  type FindManyOptions,
  type FindOptionsWhere,
} from 'typeorm';
import type { AuthenticatedUser } from '../auth/interfaces/authenticated-user.interface';
import { PaginationQueryDto } from '../common/dto/paginationQuery.dto';
import { Role } from '../common/enums/role.enum';
import { calculatePaginationOffset } from '../common/utils/pagination.util';
import { User } from '../users/entities/user.entity';
import { CreateNotificationDto } from './dto/createNotification.dto';
import { NotificationResponeDto } from './dto/notificationRespone.dto';
import { Notification } from './entities/notification.entity';

@Injectable()
export class NotificationsService {
  constructor(
    @InjectRepository(Notification)
    private readonly notificationsRepository: Repository<Notification>,
    @InjectRepository(User)
    private readonly usersRepository: Repository<User>,
    private readonly authenticationContext: AuthenticationContext<AuthenticatedUser>,
  ) {}

  async createNotification(
    receiverId: string | null,
    dto: CreateNotificationDto,
    manager?: EntityManager,
  ): Promise<string> {
    const currentUser: AuthenticatedUser =
      this.authenticationContext.requireUser();

    let notificationsRepository: Repository<Notification> =
      this.notificationsRepository;
    let usersRepository: Repository<User> = this.usersRepository;
    if (manager !== undefined) {
      notificationsRepository = manager.getRepository(Notification);
      usersRepository = manager.getRepository(User);
    }

    if (receiverId === null) {
      if (currentUser.role !== Role.ADMIN) {
        throw new ForbiddenException(
          'Chỉ admin mới được gửi thông báo toàn cục',
        );
      }
    } else {
      const receiverWhere: FindOptionsWhere<User> = { id: receiverId };
      if (currentUser.role === Role.MANAGER) {
        if (currentUser.hotelId === null) {
          throw new ForbiddenException('Manager chưa được phân công khách sạn');
        }
        receiverWhere.role = Role.STAFF;
        receiverWhere.hotelId = currentUser.hotelId;
      }
      const receiverExists: boolean =
        await usersRepository.existsBy(receiverWhere);
      if (!receiverExists) {
        throw new NotFoundException('Không tìm thấy người nhận thông báo');
      }
    }

    // Người gửi luôn là tài khoản đăng nhập, không lấy từ request.
    const notification: Notification = new Notification();
    notification.senderId = currentUser.id;
    notification.receiverId = receiverId;
    notification.title = dto.title;
    notification.message = dto.message;
    await notificationsRepository.save(notification);

    return 'tạo thông báo thành công';
  }

  async getMyNofication(): Promise<NotificationResponeDto[]> {
    const currentUser: AuthenticatedUser =
      this.authenticationContext.requireUser();

    return this.findNotifications([
      { receiverId: currentUser.id },
      { receiverId: IsNull() },
    ]);
  }

  async getSentNotifications(
    dto: PaginationQueryDto = {},
  ): Promise<NotificationResponeDto[]> {
    const currentUser: AuthenticatedUser =
      this.authenticationContext.requireUser();

    return this.findNotifications({ senderId: currentUser.id }, dto);
  }

  private async findNotifications(
    where: FindOptionsWhere<Notification> | FindOptionsWhere<Notification>[],
    dto?: PaginationQueryDto,
  ): Promise<NotificationResponeDto[]> {
    const query: FindManyOptions<Notification> = {
      where: where,
      relations: { sender: true, receiver: true },
      select: {
        id: true,
        senderId: true,
        receiverId: true,
        title: true,
        message: true,
        createdAt: true,
        sender: { id: true, fullName: true },
        receiver: { id: true, fullName: true },
      },
      order: { createdAt: 'DESC', id: 'DESC' },
    };

    if (dto !== undefined) {
      let page: number = 1;
      if (dto.page !== undefined) {
        page = Number(dto.page);
      }
      const pageSize: number = 10;
      query.skip = calculatePaginationOffset(page, pageSize);
      query.take = pageSize;
    }
    const notifications: Notification[] =
      await this.notificationsRepository.find(query);

    const responses: NotificationResponeDto[] = [];
    for (const notification of notifications) {
      responses.push(this.toResponse(notification));
    }

    return responses;
  }

  private toResponse(notification: Notification): NotificationResponeDto {
    const response: NotificationResponeDto = new NotificationResponeDto();
    response.id = notification.id;
    response.senderId = notification.senderId;
    response.senderName = notification.sender.fullName;
    response.receiverId = notification.receiverId;
    response.receiverName = null;
    if (notification.receiver !== null) {
      response.receiverName = notification.receiver.fullName;
    }
    response.title = notification.title;
    response.message = notification.message;
    response.createdAt = notification.createdAt;
    return response;
  }
}
