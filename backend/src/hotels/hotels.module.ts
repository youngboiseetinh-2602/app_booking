import { Module } from '@nestjs/common';
import { HotelsController } from './hotels.controller';
import { HotelsService } from './hotels.service';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Hotel } from './entities/hotel.entity';
import { UsersModule } from '../users/users.module';
import { HotelsPolicy } from '../authorization/policies/hotels.policy';
import { RoomTypesModule } from '../room-types/room-types.module';

@Module({
  imports: [TypeOrmModule.forFeature([Hotel]), UsersModule, RoomTypesModule],
  controllers: [HotelsController],
  providers: [HotelsService, HotelsPolicy],
})
export class HotelsModule {}
