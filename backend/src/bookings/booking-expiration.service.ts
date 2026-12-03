import {
  Injectable,
  Logger,
  type OnApplicationBootstrap,
  type OnModuleDestroy,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Raw, Repository, type UpdateResult } from 'typeorm';
import { BookingStatus } from '../common/enums/booking-status.enum';
import { Booking } from './entities/booking.entity';

@Injectable()
export class BookingExpirationService
  implements OnApplicationBootstrap, OnModuleDestroy
{
  private readonly logger: Logger = new Logger(BookingExpirationService.name);
  private timer: NodeJS.Timeout | null = null;
  private running: Promise<void> | null = null;
  private stopped: boolean = false;

  constructor(
    @InjectRepository(Booking)
    private readonly bookingsRepository: Repository<Booking>,
  ) {}

  async onApplicationBootstrap(): Promise<void> {
    // Quét ngay khi khởi động để xử lý cả booking quá hạn lúc backend tắt.
    await this.run();
    if (this.stopped) {
      return;
    }
    this.timer = setInterval((): void => {
      void this.run();
    }, 60000);
    this.timer.unref();
  }

  async onModuleDestroy(): Promise<void> {
    this.stopped = true;
    if (this.timer !== null) {
      clearInterval(this.timer);
      this.timer = null;
    }
    if (this.running !== null) {
      await this.running;
    }
  }

  private async run(): Promise<void> {
    if (this.stopped || this.running !== null) {
      return;
    }
    this.running = this.expireBookings();
    try {
      await this.running;
    } finally {
      this.running = null;
    }
  }

  private async expireBookings(): Promise<void> {
    try {
      // Một UPDATE có điều kiện: không ghi đè đơn vừa hủy hoặc đã hết hạn.
      // Dùng giờ PostgreSQL và chỉ hết hạn sau endTime, không theo startTime.
      const result: UpdateResult = await this.bookingsRepository.update(
        {
          status: In([BookingStatus.PENDING, BookingStatus.ACCEPT]),
          endTime: Raw((column: string): string => {
            return `${column} < CURRENT_TIMESTAMP`;
          }),
        },
        { status: BookingStatus.EXPIRED },
      );
      if (typeof result.affected === 'number' && result.affected > 0) {
        this.logger.log(
          `Đã chuyển ${result.affected} booking quá hạn sang EXPIRED`,
        );
      }
    } catch (error: unknown) {
      let stack: string | undefined;
      if (error instanceof Error) {
        stack = error.stack;
      }
      this.logger.error(
        'Không thể cập nhật booking quá hạn; sẽ thử lại ở lượt tiếp theo',
        stack,
      );
    }
  }
}
