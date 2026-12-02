import { Module } from '@nestjs/common';
import { RoomTypesController } from './room-types.controller';
import { RoomTypesService } from './room-types.service';
import { TypeOrmModule } from '@nestjs/typeorm';
import { RoomType } from './entities/room-type.entity';
import { Hotel } from '../hotels/entities/hotel.entity';
import { RoomsModule } from '../rooms/rooms.module';
import { RoomTypesPolicy } from '../authorization/policies/room-types.policy';

@Module({
  imports: [TypeOrmModule.forFeature([RoomType, Hotel]), RoomsModule],
  controllers: [RoomTypesController],
  providers: [RoomTypesService, RoomTypesPolicy],
  exports: [RoomTypesService],
})
export class RoomTypesModule {}
