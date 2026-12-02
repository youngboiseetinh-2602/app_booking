import {
  Body,
  Controller,
  DefaultValuePipe,
  Get,
  Param,
  ParseIntPipe,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { Authenticate, Public } from '@nestjs/authentication';
import { AuthorizationGuard, Can } from '@nestjs/authorization';
import { RoomTypesService } from './room-types.service';
import type { RoomTypeDetailResponeDto } from './dto/roomTypeDetailRespone.dto';
import type { RoomTypeResponeDto } from './dto/roomTypeRespone.dto';
import { CreateRoomTypeDto } from './dto/createRoomType.dto';
import { UpdateRoomTypeDto } from './dto/updateRoomType.dto';
import { OrderedValidationPipe } from '../common/pipes/ordered-validation.pipe';
import { RoomTypesPolicy } from '../authorization/policies/room-types.policy';
import { RoomsService } from '../rooms/rooms.service';
import { CreateRoomDto } from '../rooms/dto/createRoom.dto';
import type { RoomResponeDto } from '../rooms/dto/roomRespone.dto';
import { RoomsPolicy } from '../authorization/policies/rooms.policy';

@Public()
@Controller('room-types')
export class RoomTypesController {
  constructor(
    private readonly roomTypesService: RoomTypesService,
    private readonly roomsService: RoomsService,
  ) {}

  @Authenticate()
  @UseGuards(AuthorizationGuard)
  @Can(RoomTypesPolicy, 'createRoomType')
  @Post()
  createRoomType(
    @Body(new OrderedValidationPipe()) dto: CreateRoomTypeDto,
  ): Promise<RoomTypeResponeDto> {
    return this.roomTypesService.createRoomType(dto);
  }

  @Authenticate()
  @UseGuards(AuthorizationGuard)
  @Can(RoomsPolicy, 'createRooms')
  @Post(':roomTypeId/rooms')
  createRooms(
    @Param('roomTypeId', new ParseUUIDPipe()) roomTypeId: string,
    @Body(new OrderedValidationPipe(CreateRoomDto)) dtos: CreateRoomDto[],
  ): Promise<RoomResponeDto[]> {
    return this.roomsService.createRooms(roomTypeId, dtos);
  }

  @Authenticate()
  @UseGuards(AuthorizationGuard)
  @Can(RoomTypesPolicy, 'updateRoomType')
  @Patch(':roomTypeId')
  updateRoomType(
    @Param('roomTypeId', new ParseUUIDPipe()) roomTypeId: string,
    @Body(new OrderedValidationPipe()) dto: UpdateRoomTypeDto,
  ): Promise<string> {
    return this.roomTypesService.updateRoomType(roomTypeId, dto);
  }

  @Get()
  getAllRoomType(
    @Query('page', new DefaultValuePipe(1), new ParseIntPipe()) page: number,
  ): Promise<RoomTypeResponeDto[]> {
    return this.roomTypesService.getAllRoomType(page);
  }

  @Get(':roomTypeId')
  getRoomTypeDetail(
    @Param('roomTypeId', new ParseUUIDPipe()) roomTypeId: string,
    @Query('page', new DefaultValuePipe(1), new ParseIntPipe()) page: number,
  ): Promise<RoomTypeDetailResponeDto> {
    return this.roomTypesService.getRoomTypeDetail(roomTypeId, page);
  }
}
