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
import { UsersPolicy } from '../authorization/policies/users.policy';
import { OrderedValidationPipe } from '../common/pipes/ordered-validation.pipe';
import { RegisterDto } from '../users/dto/register.dto';
import { UsersService } from '../users/users.service';
import { HotelsService } from './hotels.service';
import type { HotelResponeDto } from './dto/hotelRespone.dto';
import { HotelsPolicy } from '../authorization/policies/hotels.policy';
import type { RoomTypeResponeDto } from '../room-types/dto/roomTypeRespone.dto';
import type { HotelDetailResponeDto } from './dto/hotelDetailRespone.dto';
import { RoomTypesService } from '../room-types/room-types.service';
import { HotelFilterDto } from './dto/hotelFilter.dto';
import { CreateHotelDto } from './dto/createHotel.dto';
import { UpdateHotelDto } from './dto/updateHotel.dto';

@Controller('hotels')
export class HotelsController {
  constructor(
    private readonly usersService: UsersService,
    private readonly hotelsService: HotelsService,
    private readonly roomTypesService: RoomTypesService,
  ) {}

  @Authenticate()
  @UseGuards(AuthorizationGuard)
  @Can(HotelsPolicy, 'createHotel')
  @Post()
  createHotel(
    @Body(new OrderedValidationPipe()) dto: CreateHotelDto,
  ): Promise<HotelResponeDto> {
    return this.hotelsService.createHotel(dto);
  }

  @Public()
  @Get('filter')
  searchHotels(
    @Query(new OrderedValidationPipe()) dto: HotelFilterDto,
  ): Promise<HotelResponeDto[]> {
    return this.hotelsService.searchHotels(dto);
  }

  @Public()
  @Get(':hotelId')
  getHotelDetail(
    @Param('hotelId', new ParseUUIDPipe()) hotelId: string,
    @Query('page', new DefaultValuePipe(1), new ParseIntPipe()) page: number,
  ): Promise<HotelDetailResponeDto> {
    return this.hotelsService.getHotelDetail(hotelId, page);
  }

  @Public()
  @Get(':hotelId/room-types')
  getRoomType(
    @Param('hotelId', new ParseUUIDPipe()) hotelId: string,
  ): Promise<RoomTypeResponeDto[]> {
    return this.roomTypesService.getRoomType(hotelId);
  }

  @Authenticate()
  @UseGuards(AuthorizationGuard)
  @Can(HotelsPolicy, 'updateStatus')
  @Patch(':hotelId/status')
  updateHotelStatus(
    @Param('hotelId', new ParseUUIDPipe()) hotelId: string,
    @Body(new OrderedValidationPipe()) dto: UpdateHotelDto,
  ): Promise<string> {
    return this.hotelsService.updateHotelStatus(hotelId, dto);
  }

  @Public()
  @Get()
  getAllHotel(
    @Query('page', new DefaultValuePipe(1), new ParseIntPipe()) page: number,
  ): Promise<HotelResponeDto[]> {
    return this.hotelsService.getAllHotel(page);
  }

  @Authenticate()
  @UseGuards(AuthorizationGuard)
  @Can(UsersPolicy, 'createManager')
  @Post(':hotelId/managers')
  createManager(
    @Param('hotelId', new ParseUUIDPipe()) hotelId: string,
    @Body(new OrderedValidationPipe()) dto: RegisterDto,
  ): Promise<string> {
    return this.usersService.createManager(dto, hotelId);
  }
}
