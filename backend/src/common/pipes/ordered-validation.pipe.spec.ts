import { BadRequestException, type ArgumentMetadata } from '@nestjs/common';
import { LoginDto } from '../../auth/dto/login.dto';
import { RegisterDto } from '../../users/dto/register.dto';
import { OrderedValidationPipe } from './ordered-validation.pipe';
import { CreateRoomDto } from '../../rooms/dto/createRoom.dto';
import { BookingRequestDto } from '../../bookings/dto/bookingRequest.dto';
import { OverlapCheckDto } from '../../bookings/dto/overlapCheck.dto';
import { HotelFilterDto } from '../../hotels/dto/hotelFilter.dto';
import { HotelBookingFilterDto } from '../../bookings/dto/hotelBookingFilter.dto';

describe('OrderedValidationPipe', (): void => {
  const pipe: OrderedValidationPipe = new OrderedValidationPipe();
  const login: ArgumentMetadata = { type: 'body', metatype: LoginDto };
  const register: ArgumentMetadata = { type: 'body', metatype: RegisterDto };
  const valid: RegisterDto = {
    username: 'duy123',
    password: '12345678',
    fullName: 'Nguyễn Hữu Duy',
    email: 'duy@example.com',
  };

  it.each([undefined, null, '', '   '])(
    'reports only missing password for %p',
    async (password: unknown): Promise<void> => {
      await expect(
        pipe.transform({ username: 'duy123', password }, login),
      ).rejects.toMatchObject({
        response: { statusCode: 400, message: 'Mật khẩu không được để trống' },
      });
    },
  );

  it('checks missing values in all fields before length', async (): Promise<void> => {
    await expect(
      pipe.transform({ username: 'x'.repeat(51) }, login),
    ).rejects.toMatchObject({
      response: { message: 'Mật khẩu không được để trống' },
    });
  });

  it('checks missing values before types', async (): Promise<void> => {
    await expect(
      pipe.transform({ username: 123 }, login),
    ).rejects.toMatchObject({
      response: { message: 'Mật khẩu không được để trống' },
    });
  });

  it('checks types before length', async (): Promise<void> => {
    await expect(
      pipe.transform({ username: 'x'.repeat(51), password: 123 }, login),
    ).rejects.toMatchObject({
      response: { message: 'Mật khẩu phải là chuỗi' },
    });
  });

  it('checks length before email format', async (): Promise<void> => {
    await expect(
      pipe.transform({ ...valid, password: '123', email: 'invalid' }, register),
    ).rejects.toMatchObject({
      response: { message: 'Mật khẩu phải có ít nhất 8 ký tự' },
    });
  });

  it('checks required email before short username', async (): Promise<void> => {
    await expect(
      pipe.transform({ ...valid, username: 'ab', email: '' }, register),
    ).rejects.toMatchObject({
      response: { message: 'Email không được để trống' },
    });
  });

  it('reports only email format once preceding stages pass', async (): Promise<void> => {
    await expect(
      pipe.transform({ ...valid, email: 'invalid' }, register),
    ).rejects.toMatchObject({
      response: { message: 'Email không đúng định dạng' },
    });
  });

  it('rejects blank full names', async (): Promise<void> => {
    await expect(
      pipe.transform({ ...valid, fullName: '   ' }, register),
    ).rejects.toMatchObject({
      response: { message: 'Họ tên không được để trống' },
    });
  });

  it.each([undefined, null])(
    'keeps phone optional for %p',
    async (phone: unknown): Promise<void> => {
      await expect(
        pipe.transform({ ...valid, phone }, register),
      ).resolves.toMatchObject(valid);
    },
  );

  it('rejects a provided blank phone', async (): Promise<void> => {
    await expect(
      pipe.transform({ ...valid, phone: ' ' }, register),
    ).rejects.toMatchObject({
      response: { message: 'Số điện thoại không được để trống' },
    });
  });

  it('still rejects additional client privileges with one error', async (): Promise<void> => {
    await expect(
      pipe.transform({ ...valid, role: 'ADMIN' }, register),
    ).rejects.toMatchObject({
      response: { message: 'property role should not exist' },
    });
  });

  it('does not alter password whitespace', async (): Promise<void> => {
    await expect(
      pipe.transform({ ...valid, password: ' 12345678 ' }, register),
    ).resolves.toMatchObject({
      password: ' 12345678 ',
    });
  });
});

describe('OrderedValidationPipe inherited DTO fields', (): void => {
  const pipe: OrderedValidationPipe = new OrderedValidationPipe();
  const booking: ArgumentMetadata = {
    type: 'body',
    metatype: BookingRequestDto,
  };
  const validBooking: BookingRequestDto = {
    roomId: '27ab2c50-c5c6-42cf-928a-140143c0d8f2',
    guestCount: 2,
    startTime: '2099-12-01T03:00:00Z',
    endTime: '2099-12-01T05:00:00Z',
  };

  it('accepts booking fields and inherited dates without changing the input', async (): Promise<void> => {
    await expect(pipe.transform(validBooking, booking)).resolves.toEqual(
      validBooking,
    );
  });

  it('checks required child and inherited fields before date formats', async (): Promise<void> => {
    await expect(
      pipe.transform({ startTime: 'invalid' }, booking),
    ).rejects.toMatchObject({
      response: { message: 'Phòng không được để trống' },
    });
    await expect(
      pipe.transform(
        { ...validBooking, startTime: 'invalid', endTime: undefined },
        booking,
      ),
    ).rejects.toMatchObject({
      response: { message: 'Thời gian kết thúc không được để trống' },
    });
  });

  it('enforces inherited date types, valid calendar dates and timezones', async (): Promise<void> => {
    const invalidDates: unknown[] = [
      123,
      'invalid',
      '2099-02-30T03:00:00Z',
      '2099-12-01T03:00:00',
    ];
    for (const startTime of invalidDates) {
      await expect(
        pipe.transform({ ...validBooking, startTime: startTime }, booking),
      ).rejects.toBeInstanceOf(BadRequestException);
    }
  });

  it('rejects protected booking fields and keeps availability restricted to dates', async (): Promise<void> => {
    await expect(
      pipe.transform({ ...validBooking, status: 'ACCEPT' }, booking),
    ).rejects.toMatchObject({
      response: { message: 'property status should not exist' },
    });
    await expect(
      pipe.transform(validBooking, {
        type: 'query',
        metatype: OverlapCheckDto,
      }),
    ).rejects.toMatchObject({
      response: { message: 'property roomId should not exist' },
    });
  });

  it('keeps inherited pagination optional and validates it for hotel filters', async (): Promise<void> => {
    const metadata: ArgumentMetadata = {
      type: 'query',
      metatype: HotelFilterDto,
    };
    await expect(pipe.transform({ name: 'Aurora' }, metadata)).resolves.toEqual(
      { name: 'Aurora' },
    );
    await expect(
      pipe.transform({ name: 'Aurora', page: '2' }, metadata),
    ).resolves.toEqual({ name: 'Aurora', page: '2' });

    const invalidPages: unknown[] = [0, '', '0', '-1', '1.5', 'abc'];
    for (const page of invalidPages) {
      await expect(
        pipe.transform({ name: 'Aurora', page: page }, metadata),
      ).rejects.toMatchObject({
        response: { message: 'Trang phải là số nguyên dương hợp lệ' },
      });
    }
  });

  it('allows name-only searching with null or omitted other filters', async (): Promise<void> => {
    await expect(
      pipe.transform({}, { type: 'query', metatype: HotelFilterDto }),
    ).resolves.toEqual({});
    await expect(
      pipe.transform(
        { name: 'Aurora', city: null, address: null },
        { type: 'query', metatype: HotelFilterDto },
      ),
    ).resolves.toEqual({ name: 'Aurora', city: null, address: null });
  });
});

describe('OrderedValidationPipe hotel booking filters', (): void => {
  const pipe: OrderedValidationPipe = new OrderedValidationPipe();
  const metadata: ArgumentMetadata = {
    type: 'query',
    metatype: HotelBookingFilterDto,
  };

  it('allows omitted filters and a valid inherited page', async (): Promise<void> => {
    await expect(pipe.transform({}, metadata)).resolves.toEqual({});
    await expect(
      pipe.transform({ status: 'CANCEL', page: '2' }, metadata),
    ).resolves.toEqual({ status: 'CANCEL', page: '2' });
  });

  it('rejects null and blank supplied filters instead of ignoring them', async (): Promise<void> => {
    for (const field of ['start', 'end', 'status']) {
      for (const value of [null, '', ' ']) {
        const input: object = { [field]: value };
        await expect(pipe.transform(input, metadata)).rejects.toBeInstanceOf(
          BadRequestException,
        );
      }
    }
  });

  it('validates types before formats across optional filters', async (): Promise<void> => {
    await expect(
      pipe.transform({ start: 'invalid', status: 123 }, metadata),
    ).rejects.toMatchObject({
      response: { message: 'Trạng thái booking phải là chuỗi' },
    });
  });
});

describe('OrderedValidationPipe arrays', (): void => {
  const pipe: OrderedValidationPipe = new OrderedValidationPipe(CreateRoomDto);
  const metadata: ArgumentMetadata = { type: 'body', metatype: Array };

  it('accepts a nonempty list of room DTOs', async (): Promise<void> => {
    const rooms: CreateRoomDto[] = [{ name: '101' }, { name: '102' }];
    await expect(pipe.transform(rooms, metadata)).resolves.toEqual(rooms);
  });

  it('rejects empty lists and invalid list or item types', async (): Promise<void> => {
    const invalidInputs: unknown[] = [
      undefined,
      null,
      {},
      [],
      ['101'],
      [null],
      [[{ name: '101' }]],
      [{ name: '101' }, 102],
    ];
    for (const input of invalidInputs) {
      await expect(pipe.transform(input, metadata)).rejects.toBeInstanceOf(
        BadRequestException,
      );
    }
  });

  it('checks required values across the entire list before length', async (): Promise<void> => {
    await expect(
      pipe.transform([{ name: 'x'.repeat(51) }, {}], metadata),
    ).rejects.toMatchObject({
      response: { message: 'Tên phòng không được để trống' },
    });
  });

  it('checks types before length across the entire list', async (): Promise<void> => {
    await expect(
      pipe.transform([{ name: 'x'.repeat(51) }, { name: 102 }], metadata),
    ).rejects.toMatchObject({
      response: { message: 'Tên phòng phải là chuỗi' },
    });
  });

  it('rejects names exceeding the column length with one message', async (): Promise<void> => {
    await expect(
      pipe.transform([{ name: '101' }, { name: 'x'.repeat(51) }], metadata),
    ).rejects.toMatchObject({
      response: { message: 'Tên phòng không được vượt quá 50 ký tự' },
    });
  });

  it('rejects status and relationship fields on list items', async (): Promise<void> => {
    await expect(
      pipe.transform(
        [{ name: '101' }, { name: '102', status: 'INACTIVE' }],
        metadata,
      ),
    ).rejects.toMatchObject({
      response: { message: 'property status should not exist' },
    });
    await expect(
      pipe.transform([{ name: '101', roomTypeId: 'untrusted' }], metadata),
    ).rejects.toMatchObject({
      response: { message: 'property roomTypeId should not exist' },
    });
  });
});
