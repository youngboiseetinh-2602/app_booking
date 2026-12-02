import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { AuthenticationContext } from '@nestjs/authentication';
import {
  QueryFailedError,
  Repository,
  type FindManyOptions,
  type UpdateResult,
} from 'typeorm';
import { RoomType } from './entities/room-type.entity';
import { RoomTypeDetailResponeDto } from './dto/roomTypeDetailRespone.dto';
import { RoomResponeDto } from '../rooms/dto/roomRespone.dto';
import { RoomTypeResponeDto } from './dto/roomTypeRespone.dto';
import { Hotel } from '../hotels/entities/hotel.entity';
import { RoomsService } from '../rooms/rooms.service';
import { calculatePaginationOffset } from '../common/utils/pagination.util';
import type { AuthenticatedUser } from '../auth/interfaces/authenticated-user.interface';
import { Role } from '../common/enums/role.enum';
import { CreateRoomTypeDto } from './dto/createRoomType.dto';
import { UpdateRoomTypeDto } from './dto/updateRoomType.dto';

@Injectable()
export class RoomTypesService {
  constructor(
    @InjectRepository(RoomType)
    private readonly roomTypesRepository: Repository<RoomType>,
    @InjectRepository(Hotel)
    private readonly hotelsRepository: Repository<Hotel>,
    private readonly roomsService: RoomsService,
    private readonly authenticationContext: AuthenticationContext<AuthenticatedUser>,
  ) {}

  async createRoomType(dto: CreateRoomTypeDto): Promise<RoomTypeResponeDto> {
    const manager: AuthenticatedUser = this.authenticationContext.requireUser();
    if (manager.role !== Role.MANAGER) {
      throw new ForbiddenException('Chỉ manager mới được phép tạo loại phòng');
    }
    if (manager.hotelId === null) {
      throw new ForbiddenException('Manager chưa được phân công khách sạn');
    }

    const hotelExists: boolean = await this.hotelsRepository.existsBy({
      id: manager.hotelId,
    });
    if (!hotelExists) {
      throw new NotFoundException('Không tìm thấy khách sạn');
    }

    // Loại phòng thuộc khách sạn của manager, không lấy hotelId từ client.
    const roomType: RoomType = new RoomType();
    roomType.hotelId = manager.hotelId;
    roomType.name = dto.name;
    roomType.description = null;
    if (dto.description !== undefined) {
      roomType.description = dto.description;
    }
    roomType.capacity = dto.capacity;
    roomType.pricePerHour = dto.pricePerHour;
    roomType.isActive = true;

    let savedRoomType: RoomType;
    try {
      savedRoomType = await this.roomTypesRepository.save(roomType);
    } catch (error: unknown) {
      if (error instanceof QueryFailedError) {
        const driverError: unknown = error.driverError;
        if (
          typeof driverError === 'object' &&
          driverError !== null &&
          'code' in driverError &&
          driverError.code === '23503'
        ) {
          // PostgreSQL dùng mã 23503 khi vi phạm khóa ngoại khách sạn.
          throw new NotFoundException('Không tìm thấy khách sạn');
        }
      }
      throw error;
    }

    const response: RoomTypeResponeDto = new RoomTypeResponeDto();
    response.id = savedRoomType.id;
    response.hotelId = savedRoomType.hotelId;
    response.name = savedRoomType.name;
    response.description = savedRoomType.description;
    response.capacity = savedRoomType.capacity;
    response.pricePerHour = savedRoomType.pricePerHour;
    response.isActive = savedRoomType.isActive;
    return response;
  }

  async updateRoomType(
    roomTypeId: string,
    dto: UpdateRoomTypeDto,
  ): Promise<string> {
    const manager: AuthenticatedUser = this.authenticationContext.requireUser();
    if (manager.role !== Role.MANAGER || manager.hotelId === null) {
      throw new ForbiddenException(
        'Chỉ manager được phân công khách sạn mới được cập nhật loại phòng',
      );
    }

    const updateData: UpdateRoomTypeDto = {};
    if (dto.name !== undefined) {
      updateData.name = dto.name;
    }
    if (dto.description !== undefined) {
      updateData.description = dto.description;
    }
    if (dto.capacity !== undefined) {
      updateData.capacity = dto.capacity;
    }
    if (dto.pricePerHour !== undefined) {
      updateData.pricePerHour = dto.pricePerHour;
    }
    if (dto.isActive !== undefined) {
      updateData.isActive = dto.isActive;
    }
    if (Object.keys(updateData).length === 0) {
      throw new BadRequestException(
        'Cần cung cấp ít nhất một thông tin để cập nhật',
      );
    }

    const roomType: RoomType | null = await this.roomTypesRepository.findOne({
      where: { id: roomTypeId },
    });
    if (roomType === null) {
      throw new NotFoundException('Không tìm thấy loại phòng');
    }
    if (roomType.hotelId !== manager.hotelId) {
      throw new ForbiddenException(
        'Bạn không được cập nhật loại phòng của khách sạn khác',
      );
    }

    // Điều kiện khách sạn được kiểm tra lại ngay trong UPDATE.
    const updateResult: UpdateResult = await this.roomTypesRepository.update(
      { id: roomTypeId, hotelId: manager.hotelId },
      updateData,
    );
    if (updateResult.affected !== 1) {
      throw new NotFoundException('Không tìm thấy loại phòng để cập nhật');
    }
    return 'Cập nhật thông tin loại phòng thành công';
  }

  async getRoomType(hotelId: string): Promise<RoomTypeResponeDto[]> {
    const hotelExists: boolean = await this.hotelsRepository.existsBy({
      id: hotelId,
    });
    if (!hotelExists) {
      throw new NotFoundException('Không tìm thấy khách sạn');
    }

    const roomTypes: RoomType[] = await this.roomTypesRepository.find({
      where: { hotelId: hotelId },
      order: { name: 'ASC', id: 'ASC' },
    });
    if (roomTypes.length === 0) {
      throw new NotFoundException('Khách sạn chưa có loại phòng nào');
    }

    const responses: RoomTypeResponeDto[] = [];
    for (const roomType of roomTypes) {
      const response: RoomTypeResponeDto = new RoomTypeResponeDto();
      response.id = roomType.id;
      response.hotelId = roomType.hotelId;
      response.name = roomType.name;
      response.description = roomType.description;
      response.capacity = roomType.capacity;
      response.pricePerHour = roomType.pricePerHour;
      response.isActive = roomType.isActive;
      responses.push(response);
    }

    return responses;
  }

  async getAllRoomType(
    page: number = 1,
    hotelId?: string,
  ): Promise<RoomTypeResponeDto[]> {
    const pageSize: number = 10;
    const offset: number = calculatePaginationOffset(page, pageSize);

    const query: FindManyOptions<RoomType> = {
      order: { name: 'ASC', id: 'ASC' },
      skip: offset,
      take: pageSize,
    };
    if (hotelId !== undefined) {
      query.where = { hotelId: hotelId };
    }
    const roomTypes: RoomType[] = await this.roomTypesRepository.find(query);
    // Detail khách sạn vẫn trả thông tin chính khi trang loại phòng rỗng.
    if (roomTypes.length === 0 && hotelId === undefined) {
      throw new NotFoundException('Không có loại phòng nào ở trang này');
    }

    const responses: RoomTypeResponeDto[] = [];
    for (const roomType of roomTypes) {
      const response: RoomTypeResponeDto = new RoomTypeResponeDto();
      response.id = roomType.id;
      response.hotelId = roomType.hotelId;
      response.name = roomType.name;
      response.description = roomType.description;
      response.capacity = roomType.capacity;
      response.pricePerHour = roomType.pricePerHour;
      response.isActive = roomType.isActive;
      responses.push(response);
    }

    return responses;
  }

  async getRoomTypeDetail(
    roomTypeId: string,
    page: number = 1,
  ): Promise<RoomTypeDetailResponeDto> {
    const roomType: RoomType | null = await this.roomTypesRepository.findOne({
      where: { id: roomTypeId },
      select: {
        id: true,
        hotelId: true,
        name: true,
        description: true,
        capacity: true,
        pricePerHour: true,
        isActive: true,
      },
    });
    if (roomType === null) {
      throw new NotFoundException('Không tìm thấy loại phòng');
    }

    const rooms: RoomResponeDto[] = await this.roomsService.getAllRoom(
      page,
      roomTypeId,
    );

    const response: RoomTypeDetailResponeDto = new RoomTypeDetailResponeDto();
    response.id = roomType.id;
    response.hotelId = roomType.hotelId;
    response.name = roomType.name;
    response.description = roomType.description;
    response.capacity = roomType.capacity;
    response.pricePerHour = roomType.pricePerHour;
    response.isActive = roomType.isActive;
    response.rooms = rooms;

    return response;
  }
}
