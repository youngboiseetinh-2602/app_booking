import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { AuthenticationContext } from '@nestjs/authentication';
import {
  ILike,
  Repository,
  type FindOptionsWhere,
  type UpdateResult,
} from 'typeorm';
import { Hotel } from './entities/hotel.entity';
import { HotelResponeDto } from './dto/hotelRespone.dto';
import type { AuthenticatedUser } from '../auth/interfaces/authenticated-user.interface';
import { HotelStatus } from '../common/enums/hotel-status.enum';
import { Role } from '../common/enums/role.enum';
import { RoomTypeResponeDto } from '../room-types/dto/roomTypeRespone.dto';
import { HotelDetailResponeDto } from './dto/hotelDetailRespone.dto';
import { RoomTypesService } from '../room-types/room-types.service';
import { HotelFilterDto } from './dto/hotelFilter.dto';
import { CreateHotelDto } from './dto/createHotel.dto';
import { UpdateHotelDto } from './dto/updateHotel.dto';
import { calculatePaginationOffset } from '../common/utils/pagination.util';

@Injectable()
export class HotelsService {
  constructor(
    @InjectRepository(Hotel)
    private readonly hotelsRepository: Repository<Hotel>,
    private readonly authenticationContext: AuthenticationContext<AuthenticatedUser>,
    private readonly roomTypesService: RoomTypesService,
  ) {}

  async createHotel(dto: CreateHotelDto): Promise<HotelResponeDto> {
    const currentUser: AuthenticatedUser =
      this.authenticationContext.requireUser();
    if (currentUser.role !== Role.ADMIN) {
      throw new ForbiddenException('Chỉ admin mới được phép tạo khách sạn');
    }

    const hotel: Hotel = new Hotel();
    hotel.name = dto.name;
    hotel.description = null;
    if (dto.description !== undefined) {
      hotel.description = dto.description;
    }
    hotel.address = dto.address;
    hotel.city = dto.city;
    hotel.phone = dto.phone;
    hotel.status = HotelStatus.ACTIVE;
    hotel.freeCancellationHours = dto.freeCancellationHours;
    hotel.cancellationFeePercent = dto.cancellationFeePercent;

    const savedHotel: Hotel = await this.hotelsRepository.save(hotel);
    const response: HotelResponeDto = this.toHotelResponeDto(savedHotel);
    return response;
  }

  async searchHotels(dto: HotelFilterDto): Promise<HotelResponeDto[]> {
    let page: number = 1;
    if (dto.page !== undefined && dto.page !== null) {
      page = Number(dto.page);
    }
    const pageSize: number = 10;
    const offset: number = calculatePaginationOffset(page, pageSize);

    // Mỗi phần tử trong mảng where của TypeORM là một nhánh OR.
    const conditions: FindOptionsWhere<Hotel>[] = [];
    if (dto.name !== undefined && dto.name !== null) {
      const name: string = dto.name.trim();
      if (name.length > 0) {
        conditions.push({ name: ILike(this.createSearchPattern(name)) });
      }
    }
    if (dto.city !== undefined && dto.city !== null) {
      const city: string = dto.city.trim();
      if (city.length > 0) {
        conditions.push({ city: ILike(this.createSearchPattern(city)) });
      }
    }
    if (dto.address !== undefined && dto.address !== null) {
      const address: string = dto.address.trim();
      if (address.length > 0) {
        conditions.push({ address: ILike(this.createSearchPattern(address)) });
      }
    }
    if (conditions.length === 0) {
      return this.getAllHotel(page);
    }

    const hotels: Hotel[] = await this.hotelsRepository.find({
      where: conditions,
      order: { name: 'ASC', id: 'ASC' },
      skip: offset,
      take: pageSize,
    });
    if (hotels.length === 0) {
      throw new NotFoundException('Không tìm thấy khách sạn phù hợp');
    }

    const responses: HotelResponeDto[] = [];
    for (const hotel of hotels) {
      const response: HotelResponeDto = this.toHotelResponeDto(hotel);
      responses.push(response);
    }
    return responses;
  }

  async getHotelDetail(
    hotelId: string,
    page: number = 1,
  ): Promise<HotelDetailResponeDto> {
    const hotel: Hotel | null = await this.hotelsRepository.findOne({
      where: { id: hotelId },
      select: {
        id: true,
        name: true,
        description: true,
        address: true,
        city: true,
        phone: true,
        status: true,
        freeCancellationHours: true,
        cancellationFeePercent: true,
      },
    });
    if (hotel === null) {
      throw new NotFoundException('Không tìm thấy khách sạn');
    }

    const roomTypes: RoomTypeResponeDto[] =
      await this.roomTypesService.getAllRoomType(page, hotelId);

    const response: HotelDetailResponeDto = new HotelDetailResponeDto();
    response.id = hotel.id;
    response.name = hotel.name;
    response.description = hotel.description;
    response.address = hotel.address;
    response.city = hotel.city;
    response.phone = hotel.phone;
    response.status = hotel.status;
    response.freeCancellationHours = hotel.freeCancellationHours;
    response.cancellationFeePercent = hotel.cancellationFeePercent;
    response.roomTypes = roomTypes;

    return response;
  }

  async updateHotelStatus(
    hotelId: string,
    dto: UpdateHotelDto,
  ): Promise<string> {
    const currentUser: AuthenticatedUser =
      this.authenticationContext.requireUser();
    if (currentUser.role !== Role.ADMIN) {
      if (
        currentUser.role !== Role.MANAGER ||
        currentUser.hotelId !== hotelId
      ) {
        throw new ForbiddenException('Bạn không được cập nhật khách sạn này');
      }
    }
    const updateData: UpdateHotelDto = {};
    if (dto.name !== undefined) {
      updateData.name = dto.name;
    }
    if (dto.description !== undefined) {
      updateData.description = dto.description;
    }
    if (dto.address !== undefined) {
      updateData.address = dto.address;
    }
    if (dto.city !== undefined) {
      updateData.city = dto.city;
    }
    if (dto.phone !== undefined) {
      updateData.phone = dto.phone;
    }
    if (dto.status !== undefined) {
      if (
        dto.status !== HotelStatus.ACTIVE &&
        dto.status !== HotelStatus.INACTIVE
      ) {
        throw new BadRequestException(
          'Trạng thái chỉ được là ACTIVE hoặc INACTIVE',
        );
      }
      updateData.status = dto.status;
    }
    if (dto.freeCancellationHours !== undefined) {
      updateData.freeCancellationHours = dto.freeCancellationHours;
    }
    if (dto.cancellationFeePercent !== undefined) {
      updateData.cancellationFeePercent = dto.cancellationFeePercent;
    }
    if (Object.keys(updateData).length === 0) {
      throw new BadRequestException(
        'Cần cung cấp ít nhất một thông tin để cập nhật',
      );
    }
    // UPDATE từng field được gửi và chờ khóa đọc của booking đang xử lý.
    const updateResult: UpdateResult = await this.hotelsRepository.update(
      { id: hotelId },
      updateData,
    );
    if (updateResult.affected !== 1) {
      throw new NotFoundException('Không tìm thấy khách sạn');
    }

    return 'Cập nhật thông tin khách sạn thành công';
  }

  async getAllHotel(page: number = 1): Promise<HotelResponeDto[]> {
    const pageSize: number = 10;
    const offset: number = calculatePaginationOffset(page, pageSize);

    const hotels: Hotel[] = await this.hotelsRepository.find({
      order: { name: 'ASC', id: 'ASC' },
      skip: offset,
      take: pageSize,
    });
    if (hotels.length === 0) {
      throw new NotFoundException('Không có khách sạn nào ở trang này');
    }

    const responses: HotelResponeDto[] = [];
    for (const hotel of hotels) {
      const response: HotelResponeDto = this.toHotelResponeDto(hotel);
      responses.push(response);
    }

    return responses;
  }
  private createSearchPattern(keyword: string): string {
    const escapedKeyword: string = keyword
      .replaceAll('\\', '\\\\')
      .replaceAll('%', '\\%')
      .replaceAll('_', '\\_');
    return '%' + escapedKeyword + '%';
  }

  private toHotelResponeDto(hotel: Hotel): HotelResponeDto {
    const response: HotelResponeDto = new HotelResponeDto();
    response.id = hotel.id;
    response.name = hotel.name;
    response.description = hotel.description;
    response.address = hotel.address;
    response.city = hotel.city;
    response.phone = hotel.phone;
    response.status = hotel.status;
    response.freeCancellationHours = hotel.freeCancellationHours;
    response.cancellationFeePercent = hotel.cancellationFeePercent;
    return response;
  }
}
