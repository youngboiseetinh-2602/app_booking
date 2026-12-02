import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import {
  In,
  Not,
  Repository,
  type EntityManager,
  type FindManyOptions,
  type UpdateResult,
} from 'typeorm';
import { AuthenticationContext } from '@nestjs/authentication';
import { Room } from './entities/room.entity';
import { RoomResponeDto } from './dto/roomRespone.dto';
import type { AuthenticatedUser } from '../auth/interfaces/authenticated-user.interface';
import { Role } from '../common/enums/role.enum';
import { RoomStatus } from '../common/enums/room-status.enum';
import { RoomType } from '../room-types/entities/room-type.entity';
import { calculatePaginationOffset } from '../common/utils/pagination.util';
import { Hotel } from '../hotels/entities/hotel.entity';
import { CreateRoomDto } from './dto/createRoom.dto';
import { UpdateRoomDto } from './dto/updateRoom.dto';

@Injectable()
export class RoomsService {
  constructor(
    @InjectRepository(Room)
    private readonly roomsRepository: Repository<Room>,
    private readonly authenticationContext: AuthenticationContext<AuthenticatedUser>,
  ) {}

  async createRooms(
    roomTypeId: string,
    dtos: CreateRoomDto[],
  ): Promise<RoomResponeDto[]> {
    const currentUser: AuthenticatedUser =
      this.authenticationContext.requireUser();
    if (currentUser.role !== Role.MANAGER || currentUser.hotelId === null) {
      throw new ForbiddenException(
        'Chỉ manager được phân công khách sạn mới được tạo phòng',
      );
    }
    if (dtos.length === 0) {
      throw new BadRequestException('Cần cung cấp ít nhất một phòng');
    }

    const roomNames: string[] = [];
    const uniqueNames: Set<string> = new Set<string>();
    for (const dto of dtos) {
      const name: string = dto.name.trim();
      if (name.length === 0) {
        throw new BadRequestException('Tên phòng không được để trống');
      }
      if (uniqueNames.has(name)) {
        throw new BadRequestException('Tên phòng bị trùng trong danh sách');
      }
      uniqueNames.add(name);
      roomNames.push(name);
    }

    return this.roomsRepository.manager.transaction(
      'READ COMMITTED',
      async (manager: EntityManager): Promise<RoomResponeDto[]> => {
        const roomType: RoomType | null = await manager
          .getRepository(RoomType)
          .findOne({
            where: { id: roomTypeId },
            lock: { mode: 'pessimistic_read' },
          });
        if (roomType === null) {
          throw new NotFoundException('Không tìm thấy loại phòng');
        }
        if (roomType.hotelId !== currentUser.hotelId) {
          throw new ForbiddenException(
            'Bạn không được tạo phòng cho khách sạn khác',
          );
        }

        // Khóa khách sạn để các request tạo phòng không chèn trùng tên đồng thời.
        const hotel: Hotel | null = await manager.getRepository(Hotel).findOne({
          where: { id: roomType.hotelId },
          lock: { mode: 'pessimistic_write' },
        });
        if (hotel === null) {
          throw new NotFoundException('Không tìm thấy khách sạn');
        }

        const repository: Repository<Room> = manager.getRepository(Room);
        const roomExists: boolean = await repository.exists({
          where: {
            name: In(roomNames),
            roomType: { hotelId: hotel.id },
          },
        });
        if (roomExists) {
          throw new ConflictException('Tên phòng đã tồn tại trong khách sạn');
        }

        const rooms: Room[] = [];
        for (const name of roomNames) {
          const room: Room = new Room();
          room.roomTypeId = roomType.id;
          room.name = name;
          room.status = RoomStatus.ACTIVE;
          rooms.push(room);
        }
        const savedRooms: Room[] = await repository.save(rooms);

        const responses: RoomResponeDto[] = [];
        for (const room of savedRooms) {
          const response: RoomResponeDto = new RoomResponeDto();
          response.id = room.id;
          response.roomTypeId = room.roomTypeId;
          response.name = room.name;
          response.status = room.status;
          responses.push(response);
        }
        return responses;
      },
    );
  }

  async updateRoomStatus(roomId: string, dto: UpdateRoomDto): Promise<string> {
    const currentUser: AuthenticatedUser =
      this.authenticationContext.requireUser();
    if (
      (currentUser.role !== Role.STAFF && currentUser.role !== Role.MANAGER) ||
      currentUser.hotelId === null
    ) {
      throw new ForbiddenException(
        'Chỉ staff hoặc manager được phân công khách sạn mới được cập nhật phòng',
      );
    }
    const updateData: UpdateRoomDto = {};
    if (dto.name !== undefined) {
      const name: string = dto.name.trim();
      if (name.length === 0) {
        throw new BadRequestException('Tên phòng không được để trống');
      }
      updateData.name = name;
    }
    if (dto.status !== undefined) {
      if (
        dto.status !== RoomStatus.ACTIVE &&
        dto.status !== RoomStatus.INACTIVE
      ) {
        throw new BadRequestException(
          'Trạng thái chỉ được là ACTIVE hoặc INACTIVE',
        );
      }
      updateData.status = dto.status;
    }
    if (Object.keys(updateData).length === 0) {
      throw new BadRequestException(
        'Cần cung cấp ít nhất một thông tin để cập nhật',
      );
    }

    await this.roomsRepository.manager.transaction(
      'READ COMMITTED',
      async (manager: EntityManager): Promise<void> => {
        const repository: Repository<Room> = manager.getRepository(Room);
        // Khóa cùng bản ghi phòng với luồng đặt booking để hai thao tác chờ nhau.
        const room: Room | null = await repository.findOne({
          where: { id: roomId },
          lock: { mode: 'pessimistic_write' },
        });
        if (room === null) {
          throw new NotFoundException('Không tìm thấy phòng');
        }

        const roomType: RoomType | null = await manager
          .getRepository(RoomType)
          .findOne({
            where: { id: room.roomTypeId },
            lock: { mode: 'pessimistic_read' },
          });
        if (roomType === null || roomType.hotelId !== currentUser.hotelId) {
          throw new ForbiddenException(
            'Bạn không được cập nhật phòng của khách sạn khác',
          );
        }

        if (updateData.name !== undefined && updateData.name !== room.name) {
          // Dùng cùng khóa với tạo phòng để chống trùng tên khi cập nhật đồng thời.
          const hotel: Hotel | null = await manager
            .getRepository(Hotel)
            .findOne({
              where: { id: roomType.hotelId },
              lock: { mode: 'pessimistic_write' },
            });
          if (hotel === null) {
            throw new NotFoundException('Không tìm thấy khách sạn');
          }
          const roomExists: boolean = await repository.exists({
            where: {
              id: Not(room.id),
              name: updateData.name,
              roomType: { hotelId: hotel.id },
            },
          });
          if (roomExists) {
            throw new ConflictException('Tên phòng đã tồn tại trong khách sạn');
          }
        }
        const updateResult: UpdateResult = await repository.update(
          { id: room.id },
          updateData,
        );
        if (updateResult.affected !== 1) {
          throw new NotFoundException('Không tìm thấy phòng');
        }
      },
    );

    return 'Cập nhật thông tin phòng thành công';
  }

  async getAllRoom(
    page: number = 1,
    roomTypeId?: string,
  ): Promise<RoomResponeDto[]> {
    const pageSize: number = 10;
    const offset: number = calculatePaginationOffset(page, pageSize);

    const query: FindManyOptions<Room> = {
      order: { name: 'ASC', id: 'ASC' },
      skip: offset,
      take: pageSize,
    };
    if (roomTypeId !== undefined) {
      query.where = { roomTypeId: roomTypeId };
    }
    const rooms: Room[] = await this.roomsRepository.find(query);
    // Detail loại phòng vẫn trả thông tin chính khi trang phòng rỗng.
    if (rooms.length === 0 && roomTypeId === undefined) {
      throw new NotFoundException('Không có phòng nào ở trang này');
    }

    const responses: RoomResponeDto[] = [];
    for (const room of rooms) {
      const response: RoomResponeDto = new RoomResponeDto();
      response.id = room.id;
      response.roomTypeId = room.roomTypeId;
      response.name = room.name;
      response.status = room.status;
      responses.push(response);
    }

    return responses;
  }
}
