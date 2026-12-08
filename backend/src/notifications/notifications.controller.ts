import { Authenticate } from '@nestjs/authentication';
import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
} from '@nestjs/common';
import { PaginationQueryDto } from '../common/dto/paginationQuery.dto';
import { OrderedValidationPipe } from '../common/pipes/ordered-validation.pipe';
import { CreateNotificationDto } from './dto/createNotification.dto';
import type { NotificationResponeDto } from './dto/notificationRespone.dto';
import { NotificationsService } from './notifications.service';

@Authenticate()
@Controller('notifications')
export class NotificationsController {
  constructor(private readonly notificationsService: NotificationsService) {}

  @Post()
  createGlobalNotification(
    @Body(new OrderedValidationPipe()) dto: CreateNotificationDto,
  ): Promise<string> {
    return this.notificationsService.createNotification(null, dto);
  }

  @Post(':receiverId')
  createNotification(
    @Param('receiverId', new ParseUUIDPipe()) receiverId: string,
    @Body(new OrderedValidationPipe()) dto: CreateNotificationDto,
  ): Promise<string> {
    return this.notificationsService.createNotification(receiverId, dto);
  }

  @Get('me')
  getMyNofication(): Promise<NotificationResponeDto[]> {
    return this.notificationsService.getMyNofication();
  }

  @Get('sent')
  getSentNotifications(
    @Query(new OrderedValidationPipe()) dto: PaginationQueryDto,
  ): Promise<NotificationResponeDto[]> {
    return this.notificationsService.getSentNotifications(dto);
  }
}
