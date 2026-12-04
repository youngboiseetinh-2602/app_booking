import {
  BadRequestException,
  type ArgumentMetadata,
  type Type,
} from '@nestjs/common';
import { CancelBookingDto } from '../../bookings/dto/cancelBooking.dto';
import { HotelStatus } from '../enums/hotel-status.enum';
import { Role } from '../enums/role.enum';
import { RoomStatus } from '../enums/room-status.enum';
import { UserStatus } from '../enums/user-status.enum';
import { CreateHotelDto } from '../../hotels/dto/createHotel.dto';
import { UpdateHotelDto } from '../../hotels/dto/updateHotel.dto';
import { CreateRoomTypeDto } from '../../room-types/dto/createRoomType.dto';
import { UpdateRoomTypeDto } from '../../room-types/dto/updateRoomType.dto';
import { UpdateRoomDto } from '../../rooms/dto/updateRoom.dto';
import { UpdateProfileDto } from '../../users/dto/update-profile.dto';
import { UserFilterDto } from '../../users/dto/userFilter.dto';
import { OrderedValidationPipe } from './ordered-validation.pipe';

interface InvalidInput {
  name: string;
  dto: Type<object>;
  body: object;
}

describe('Management request validation', (): void => {
  const pipe = new OrderedValidationPipe();
  const hotel: CreateHotelDto = {
    name: 'Test hotel',
    description: null,
    address: '101 Test Street',
    city: 'Ha Noi',
    phone: '0901234567',
    freeCancellationHours: 0,
    cancellationFeePercent: 0,
  };

  function validate(dto: Type<object>, body: object): Promise<unknown> {
    const metadata: ArgumentMetadata = { type: 'body', metatype: dto };
    return pipe.transform(body, metadata);
  }

  it.each([0, 100])(
    'accepts the %i percent cancellation boundary without losing zero values',
    async (percent: number): Promise<void> => {
      const body = { ...hotel, cancellationFeePercent: percent };
      await expect(validate(CreateHotelDto, body)).resolves.toEqual(body);
    },
  );

  it('accepts a full hotel patch including nullable description and inactive status', async (): Promise<void> => {
    const body = { ...hotel, status: HotelStatus.INACTIVE };
    await expect(validate(UpdateHotelDto, body)).resolves.toEqual(body);
  });

  it.each([UpdateHotelDto, UpdateRoomTypeDto, UpdateRoomDto, UpdateProfileDto])(
    'allows omitted patch fields for %p',
    async (dto: Type<object>): Promise<void> => {
      await expect(validate(dto, {})).resolves.toEqual({});
    },
  );

  it('accepts a free room type and preserves false, zero and null in a patch', async (): Promise<void> => {
    const roomType: CreateRoomTypeDto = {
      name: 'Single',
      capacity: 1,
      pricePerHour: 0,
      description: null,
    };
    await expect(validate(CreateRoomTypeDto, roomType)).resolves.toEqual(
      roomType,
    );
    const patch = { ...roomType, isActive: false };
    await expect(validate(UpdateRoomTypeDto, patch)).resolves.toEqual(patch);
  });

  it('accepts room names and active/inactive status updates', async (): Promise<void> => {
    for (const status of [RoomStatus.ACTIVE, RoomStatus.INACTIVE]) {
      const body: UpdateRoomDto = { name: '101', status };
      await expect(validate(UpdateRoomDto, body)).resolves.toEqual(body);
    }
  });

  it('allows profile changes and explicitly clearing the optional phone', async (): Promise<void> => {
    const body: UpdateProfileDto = {
      fullName: 'Test Customer',
      email: 'customer@example.com',
      phone: null,
    };
    await expect(validate(UpdateProfileDto, body)).resolves.toEqual(body);
  });

  it('accepts valid user filters together with inherited pagination', async (): Promise<void> => {
    await expect(validate(UserFilterDto, {})).resolves.toEqual({});
    const body: UserFilterDto = {
      page: '2',
      role: Role.STAFF,
      status: UserStatus.INACTIVE,
      hotelId: '00000000-0000-4000-8000-000000000001',
    };
    await expect(validate(UserFilterDto, body)).resolves.toEqual(body);
  });

  it.each([0, 2147483647])(
    'accepts an integer cancellation quote of %i',
    async (fee: number): Promise<void> => {
      await expect(
        validate(CancelBookingDto, { expectedCancellationFee: fee }),
      ).resolves.toEqual({ expectedCancellationFee: fee });
    },
  );

  const invalid: InvalidInput[] = [
    {
      name: 'hotel name missing',
      dto: CreateHotelDto,
      body: { ...hotel, name: undefined },
    },
    { name: 'hotel name blank', dto: UpdateHotelDto, body: { name: '  ' } },
    {
      name: 'hotel address null',
      dto: UpdateHotelDto,
      body: { address: null },
    },
    {
      name: 'hotel city is not text',
      dto: UpdateHotelDto,
      body: { city: 123 },
    },
    {
      name: 'hotel phone too long',
      dto: UpdateHotelDto,
      body: { phone: '1'.repeat(16) },
    },
    {
      name: 'unknown hotel status',
      dto: UpdateHotelDto,
      body: { status: 'DELETED' },
    },
    {
      name: 'negative free cancellation hours',
      dto: UpdateHotelDto,
      body: { freeCancellationHours: -1 },
    },
    {
      name: 'fractional free cancellation hours',
      dto: CreateHotelDto,
      body: { ...hotel, freeCancellationHours: 0.5 },
    },
    {
      name: 'negative cancellation percent',
      dto: CreateHotelDto,
      body: { ...hotel, cancellationFeePercent: -1 },
    },
    {
      name: 'cancellation percent exceeds 100',
      dto: UpdateHotelDto,
      body: { cancellationFeePercent: 101 },
    },
    {
      name: 'room type lacks capacity',
      dto: CreateRoomTypeDto,
      body: { name: 'Single', pricePerHour: 0 },
    },
    { name: 'zero capacity', dto: UpdateRoomTypeDto, body: { capacity: 0 } },
    {
      name: 'negative hourly price',
      dto: UpdateRoomTypeDto,
      body: { pricePerHour: -1 },
    },
    {
      name: 'hourly price sent as text',
      dto: CreateRoomTypeDto,
      body: { name: 'Single', capacity: 1, pricePerHour: '1000' },
    },
    {
      name: 'activation sent as text',
      dto: UpdateRoomTypeDto,
      body: { isActive: 'false' },
    },
    {
      name: 'null activation',
      dto: UpdateRoomTypeDto,
      body: { isActive: null },
    },
    {
      name: 'room name too long',
      dto: UpdateRoomDto,
      body: { name: 'a'.repeat(51) },
    },
    {
      name: 'unknown room status',
      dto: UpdateRoomDto,
      body: { status: 'FREE' },
    },
    {
      name: 'empty profile name',
      dto: UpdateProfileDto,
      body: { fullName: '' },
    },
    {
      name: 'invalid profile email',
      dto: UpdateProfileDto,
      body: { email: 'invalid' },
    },
    { name: 'blank phone', dto: UpdateProfileDto, body: { phone: ' ' } },
    {
      name: 'client-supplied profile privileges',
      dto: UpdateProfileDto,
      body: { role: Role.ADMIN, hotelId: 'another-hotel' },
    },
    {
      name: 'unknown user role filter',
      dto: UserFilterDto,
      body: { role: 'OWNER' },
    },
    {
      name: 'empty user status filter',
      dto: UserFilterDto,
      body: { status: '' },
    },
    {
      name: 'invalid hotel ID filter',
      dto: UserFilterDto,
      body: { hotelId: 'not-a-uuid' },
    },
    { name: 'zero page filter', dto: UserFilterDto, body: { page: '0' } },
    {
      name: 'negative cancellation fee',
      dto: CancelBookingDto,
      body: { expectedCancellationFee: -1 },
    },
    {
      name: 'fractional cancellation fee',
      dto: CancelBookingDto,
      body: { expectedCancellationFee: 0.5 },
    },
    {
      name: 'cancellation fee overflows integer storage',
      dto: CancelBookingDto,
      body: { expectedCancellationFee: 2147483648 },
    },
    {
      name: 'null cancellation fee',
      dto: CancelBookingDto,
      body: { expectedCancellationFee: null },
    },
    {
      name: 'client-supplied cancellation policy',
      dto: CancelBookingDto,
      body: { expectedCancellationFee: 0, cancellationFeePercent: 0 },
    },
  ];

  it.each(invalid)(
    'rejects $name',
    async (scenario: InvalidInput): Promise<void> => {
      await expect(
        validate(scenario.dto, scenario.body),
      ).rejects.toBeInstanceOf(BadRequestException);
    },
  );
});
