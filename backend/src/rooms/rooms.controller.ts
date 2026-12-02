import {
  Body,
  Controller,
  DefaultValuePipe,
  Get,
  Param,
  ParseIntPipe,
  ParseUUIDPipe,
  Patch,
  Query,
  UseGuards,
} from '@nestjs/common';
import { Authenticate, Public } from '@nestjs/authentication';
import { AuthorizationGuard, Can } from '@nestjs/authorization';
import { RoomsService } from './rooms.service';
import type { RoomResponeDto } from './dto/roomRespone.dto';
import { UpdateRoomDto } from './dto/updateRoom.dto';
import { OrderedValidationPipe } from '../common/pipes/ordered-validation.pipe';
import { RoomsPolicy } from '../authorization/policies/rooms.policy';

@Public()
@Controller('rooms')
export class RoomsController {
  constructor(private readonly roomsService: RoomsService) {}

  @Authenticate()
  @UseGuards(AuthorizationGuard)
  @Can(RoomsPolicy, 'updateStatus')
  @Patch(':roomId/status')
  updateRoomStatus(
    @Param('roomId', new ParseUUIDPipe()) roomId: string,
    @Body(new OrderedValidationPipe()) dto: UpdateRoomDto,
  ): Promise<string> {
    return this.roomsService.updateRoomStatus(roomId, dto);
  }

  @Get()
  getAllRoom(
    @Query('page', new DefaultValuePipe(1), new ParseIntPipe()) page: number,
  ): Promise<RoomResponeDto[]> {
    return this.roomsService.getAllRoom(page);
  }
}
