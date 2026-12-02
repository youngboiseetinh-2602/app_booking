import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { Authenticate, Public } from '@nestjs/authentication';
import { AuthorizationGuard, Can } from '@nestjs/authorization';
import { UsersPolicy } from '../authorization/policies/users.policy';
import { RegisterDto } from './dto/register.dto';
import { UsersService } from './users.service';
import { OrderedValidationPipe } from '../common/pipes/ordered-validation.pipe';
import type { UserResponeDto } from './dto/userRespone.dto';
import { UpdateProfileDto } from './dto/update-profile.dto';
import { PaginationQueryDto } from '../common/dto/paginationQuery.dto';
import { UserFilterDto } from './dto/userFilter.dto';
import type { UsersResponeDto } from './dto/usersRespone.dto';
import { UpdateUserStatusDto } from './dto/updateUserStatus.dto';

@Controller('users')
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Authenticate()
  @UseGuards(AuthorizationGuard)
  @Can(UsersPolicy, 'getHotelStaff')
  @Get('staff')
  getHotelStaff(
    @Query(new OrderedValidationPipe()) dto: PaginationQueryDto,
  ): Promise<UsersResponeDto> {
    return this.usersService.getHotelStaff(dto);
  }

  @Authenticate()
  @UseGuards(AuthorizationGuard)
  @Can(UsersPolicy, 'getAllUsers')
  @Get()
  getAllUsers(
    @Query(new OrderedValidationPipe()) dto: UserFilterDto,
  ): Promise<UsersResponeDto> {
    return this.usersService.getAllUsers(dto);
  }

  @Authenticate()
  @UseGuards(AuthorizationGuard)
  @Can(UsersPolicy, 'createStaff')
  @Post('staff')
  createStaff(
    @Body(new OrderedValidationPipe()) dto: RegisterDto,
  ): Promise<string> {
    return this.usersService.createStaff(dto);
  }

  @Authenticate()
  @Get('me')
  getProfile(): Promise<UserResponeDto> {
    return this.usersService.getProfile();
  }

  @Authenticate()
  @Patch('me')
  updateProfile(
    @Body(new OrderedValidationPipe()) dto: UpdateProfileDto,
  ): Promise<UserResponeDto> {
    return this.usersService.updateProfile(dto);
  }

  @Authenticate()
  @UseGuards(AuthorizationGuard)
  @Can(UsersPolicy, 'updateStaffStatus')
  @Patch('staff/:userId/status')
  updateStaffStatus(
    @Param('userId', new ParseUUIDPipe()) userId: string,
    @Body(new OrderedValidationPipe()) dto: UpdateUserStatusDto,
  ): Promise<string> {
    return this.usersService.updateStaffStatus(userId, dto);
  }

  @Authenticate()
  @UseGuards(AuthorizationGuard)
  @Can(UsersPolicy, 'updateUserStatusByAdmin')
  @Patch(':userId/status')
  updateUserStatusByAdmin(
    @Param('userId', new ParseUUIDPipe()) userId: string,
    @Body(new OrderedValidationPipe()) dto: UpdateUserStatusDto,
  ): Promise<string> {
    return this.usersService.updateUserStatusByAdmin(userId, dto);
  }

  @Public()
  @Post('register')
  register(
    @Body(new OrderedValidationPipe())
    dto: RegisterDto,
  ): Promise<string> {
    return this.usersService.register(dto);
  }
}
