import { jest } from '@jest/globals';
import { AuthenticationContext } from '@nestjs/authentication';
import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { DataSource, EntityManager, Repository } from 'typeorm';
import type { AuthenticatedUser } from '../auth/interfaces/authenticated-user.interface';
import { Role } from '../common/enums/role.enum';
import { OrderedValidationPipe } from '../common/pipes/ordered-validation.pipe';
import { ReviewResponeDto } from './dto/reviewRespone.dto';
import { ReviewRequestDto } from './dto/reviewRequest.dto';
import type { Review } from './entities/review.entity';
import type { ReviewsService } from './reviews.service';
import type { Hotel } from '../hotels/entities/hotel.entity';

jest.unstable_mockModule('../hotels/entities/hotel.entity', () => ({
  Hotel: class Hotel {},
}));

jest.unstable_mockModule('./entities/review.entity', () => ({
  Review: class Review {},
}));

describe('ReviewsService.getMyReview', (): void => {
  let service: ReviewsService;
  let Service: typeof import('./reviews.service').ReviewsService;
  let ReviewEntity: typeof import('./entities/review.entity').Review;
  let HotelEntity: typeof import('../hotels/entities/hotel.entity').Hotel;
  const find = jest.fn<Repository<Review>['find']>();
  const hotelExists = jest.fn<Repository<Hotel>['existsBy']>();
  let reviewsRepository: Repository<Review>;
  const context: AuthenticationContext<AuthenticatedUser> =
    new AuthenticationContext<AuthenticatedUser>();
  const currentUser: AuthenticatedUser = {
    id: '8c1de0c4-d314-419b-9610-df2ba1677ae0',
    username: 'customer',
    role: Role.CUSTOMER,
    hotelId: null,
  };

  beforeAll(async (): Promise<void> => {
    Service = (await import('./reviews.service.js')).ReviewsService;
    ReviewEntity = (await import('./entities/review.entity.js')).Review;
    HotelEntity = (await import('../hotels/entities/hotel.entity.js')).Hotel;
  });

  beforeEach((): void => {
    find.mockReset();
    find.mockResolvedValue([]);
    hotelExists.mockReset();
    hotelExists.mockResolvedValue(true);
    const manager: EntityManager = new EntityManager(
      new DataSource({ type: 'postgres' }),
    );
    reviewsRepository = manager.getRepository(ReviewEntity);
    const hotelsRepository: Repository<Hotel> =
      manager.getRepository(HotelEntity);
    jest.spyOn(reviewsRepository, 'find').mockImplementation(find);
    jest.spyOn(hotelsRepository, 'existsBy').mockImplementation(hotelExists);
    service = new Service(reviewsRepository, context, hotelsRepository);
  });

  describe('updateReview', (): void => {
    let review: Review;
    let findOneBy: jest.SpiedFunction<Repository<Review>['findOneBy']>;
    let update: jest.SpiedFunction<Repository<Review>['update']>;
    const dto: ReviewRequestDto = { comment: 'Nội dung mới', starRate: 4 };

    beforeEach((): void => {
      review = new ReviewEntity();
      review.id = 'review-id';
      review.userId = currentUser.id;
      review.hotelId = 'hotel-id';
      review.comment = 'Nội dung cũ';
      review.starRate = 5;
      findOneBy = jest
        .spyOn(reviewsRepository, 'findOneBy')
        .mockResolvedValue(review);
      update = jest
        .spyOn(reviewsRepository, 'update')
        .mockResolvedValue({ affected: 1, raw: [], generatedMaps: [] });
    });

    function edit(): Promise<string> {
      return context.run({ user: currentUser }, (): Promise<string> =>
        service.updateReview(review.id, dto),
      );
    }

    it('updates only comment and stars using the authenticated author in the condition', async (): Promise<void> => {
      await expect(edit()).resolves.toBe('Cập nhật đánh giá thành công');
      expect(update).toHaveBeenCalledWith(
        { id: review.id, userId: currentUser.id },
        { comment: dto.comment, starRate: dto.starRate },
      );
      expect(update).toHaveBeenCalledTimes(1);
    });

    it('requires authentication before accessing the database', async (): Promise<void> => {
      await expect(service.updateReview(review.id, dto)).rejects.toThrow();
      expect(findOneBy).not.toHaveBeenCalled();
      expect(update).not.toHaveBeenCalled();
    });

    it('returns 404 for a missing review', async (): Promise<void> => {
      findOneBy.mockResolvedValue(null);
      await expect(edit()).rejects.toBeInstanceOf(NotFoundException);
      expect(update).not.toHaveBeenCalled();
    });

    it('denies edits to another author review', async (): Promise<void> => {
      review.userId = 'another-user';
      await expect(edit()).rejects.toBeInstanceOf(ForbiddenException);
      expect(update).not.toHaveBeenCalled();
    });

    it('does not recreate a review deleted between lookup and update', async (): Promise<void> => {
      update.mockResolvedValue({ affected: 0, raw: [], generatedMaps: [] });
      await expect(edit()).rejects.toBeInstanceOf(NotFoundException);
    });

    it('propagates database failures', async (): Promise<void> => {
      const error: Error = new Error('Database unavailable');
      update.mockRejectedValue(error);
      await expect(edit()).rejects.toBe(error);
    });
  });

  describe('createReview', (): void => {
    const hotelId: string = '27ab2c50-c5c6-42cf-928a-140143c0d8f2';
    const dto: ReviewRequestDto = {
      comment: 'Phòng sạch, nhân viên thân thiện',
      starRate: 5,
    };
    let save: jest.SpiedFunction<Repository<Review>['save']>;

    beforeEach((): void => {
      save = jest
        .spyOn(reviewsRepository, 'save')
        .mockResolvedValue(new ReviewEntity());
    });

    function create(): Promise<string> {
      return context.run({ user: currentUser }, (): Promise<string> =>
        service.createReview(hotelId, dto),
      );
    }

    it('saves hotel, comment and stars with the authenticated author', async (): Promise<void> => {
      await expect(create()).resolves.toBe('Tạo đánh giá thành công');
      expect(hotelExists).toHaveBeenCalledWith({ id: hotelId });
      expect(save).toHaveBeenCalledTimes(1);
      expect(save).toHaveBeenCalledWith({
        hotelId: hotelId,
        userId: currentUser.id,
        comment: dto.comment,
        starRate: dto.starRate,
      });
    });

    it('requires authentication before accessing the database', async (): Promise<void> => {
      await expect(service.createReview(hotelId, dto)).rejects.toThrow();
      expect(hotelExists).not.toHaveBeenCalled();
      expect(save).not.toHaveBeenCalled();
    });

    it('returns 404 without saving if the hotel does not exist', async (): Promise<void> => {
      hotelExists.mockResolvedValue(false);
      await expect(create()).rejects.toBeInstanceOf(NotFoundException);
      expect(save).not.toHaveBeenCalled();
    });

    it('propagates save failures', async (): Promise<void> => {
      const error: Error = new Error('Database unavailable');
      save.mockRejectedValue(error);
      await expect(create()).rejects.toBe(error);
    });
  });

  describe('getAllReview', (): void => {
    const hotelId: string = '27ab2c50-c5c6-42cf-928a-140143c0d8f2';

    it('returns 404 for a missing hotel before querying reviews', async (): Promise<void> => {
      hotelExists.mockResolvedValue(false);
      await expect(service.getAllReview(hotelId)).rejects.toThrow(
        'Không tìm thấy khách sạn',
      );
      expect(hotelExists).toHaveBeenCalledWith({ id: hotelId });
      expect(find).not.toHaveBeenCalled();
    });

    it.each([1, 2])(
      'returns 404 for an empty page %s',
      async (page: number): Promise<void> => {
        await expect(
          service.getAllReview(hotelId, page),
        ).rejects.toBeInstanceOf(NotFoundException);
      },
    );

    it.each([0, -1, 1.5, NaN, Infinity, Number.MAX_SAFE_INTEGER])(
      'rejects invalid page %s before querying',
      async (page: number): Promise<void> => {
        await expect(
          service.getAllReview(hotelId, page),
        ).rejects.toBeInstanceOf(BadRequestException);
        expect(hotelExists).not.toHaveBeenCalled();
        expect(find).not.toHaveBeenCalled();
      },
    );

    it('defaults to page 1 and returns public DTOs without authentication', async (): Promise<void> => {
      const review: Review = new ReviewEntity();
      review.id = '19b2d2b7-fb63-4b05-a290-25af17a76529';
      review.hotelId = hotelId;
      review.comment = 'Phòng sạch';
      review.starRate = 5;
      Reflect.set(review, 'hotel', { name: 'The Aurora Hotel' });
      Reflect.set(review, 'user', {
        fullName: 'Nguyễn Hữu Duy',
        passwordHash: 'private',
      });
      find.mockResolvedValue([review]);

      const responses: ReviewResponeDto[] = await service.getAllReview(hotelId);
      expect(responses).toEqual([
        {
          id: review.id,
          hotelId: hotelId,
          hotelName: 'The Aurora Hotel',
          reviewerName: 'Nguyễn Hữu Duy',
          comment: 'Phòng sạch',
          starRate: 5,
        },
      ]);
      expect(responses[0]).toBeInstanceOf(ReviewResponeDto);
      expect(find).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { hotelId: hotelId },
          skip: 0,
          take: 10,
          order: { id: 'DESC' },
        }),
      );
    });

    it('requests page 2 with a fixed limit of 10', async (): Promise<void> => {
      await expect(service.getAllReview(hotelId, 2)).rejects.toBeInstanceOf(
        NotFoundException,
      );
      expect(find).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { hotelId: hotelId },
          skip: 10,
          take: 10,
        }),
      );
    });

    it('propagates hotel lookup failures', async (): Promise<void> => {
      const error: Error = new Error('Database unavailable');
      hotelExists.mockRejectedValue(error);
      await expect(service.getAllReview(hotelId)).rejects.toBe(error);
      expect(find).not.toHaveBeenCalled();
    });

    it('propagates review query failures', async (): Promise<void> => {
      const error: Error = new Error('Database unavailable');
      find.mockRejectedValue(error);
      await expect(service.getAllReview(hotelId)).rejects.toBe(error);
    });
  });

  it('requires an authenticated user before querying', async (): Promise<void> => {
    await expect(service.getMyReview()).rejects.toThrow();
    expect(find).not.toHaveBeenCalled();
  });

  it('returns 404 if the current user has no reviews', async (): Promise<void> => {
    await expect(
      context.run({ user: currentUser }, (): Promise<ReviewResponeDto[]> =>
        service.getMyReview(),
      ),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(find).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { userId: currentUser.id },
        relations: { hotel: true, user: true },
        order: { id: 'DESC' },
        skip: 0,
        take: 10,
      }),
    );
  });

  it('requests the second page of the current user reviews and returns 404 for an empty page', async (): Promise<void> => {
    await expect(
      context.run({ user: currentUser }, (): Promise<ReviewResponeDto[]> =>
        service.getMyReview(2),
      ),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(find).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { userId: currentUser.id },
        order: { id: 'DESC' },
        skip: 10,
        take: 10,
      }),
    );
  });

  it.each([0, -1, 1.5, NaN, Infinity, Number.MAX_SAFE_INTEGER])(
    'rejects invalid current user review page %s before querying',
    async (page: number): Promise<void> => {
      await expect(
        context.run({ user: currentUser }, (): Promise<ReviewResponeDto[]> =>
          service.getMyReview(page),
        ),
      ).rejects.toBeInstanceOf(BadRequestException);
      expect(find).not.toHaveBeenCalled();
    },
  );

  it('returns review ID, display names, comment and stars without sensitive data', async (): Promise<void> => {
    const review: Review = new ReviewEntity();
    review.id = '19b2d2b7-fb63-4b05-a290-25af17a76529';
    review.userId = currentUser.id;
    review.hotelId = '27ab2c50-c5c6-42cf-928a-140143c0d8f2';
    review.comment = 'Phòng sạch, nhân viên thân thiện';
    review.starRate = 5;
    Reflect.set(review, 'user', {
      fullName: 'Nguyễn Hữu Duy',
      passwordHash: 'private',
    });
    Reflect.set(review, 'hotel', {
      id: review.hotelId,
      name: 'The Aurora Hotel',
    });
    find.mockResolvedValue([review]);

    const responses: ReviewResponeDto[] = await context.run(
      { user: currentUser },
      (): Promise<ReviewResponeDto[]> => service.getMyReview(),
    );
    expect(responses).toHaveLength(1);
    expect(responses[0]).toBeInstanceOf(ReviewResponeDto);
    expect(responses[0]).toEqual({
      id: review.id,
      hotelId: review.hotelId,
      hotelName: 'The Aurora Hotel',
      reviewerName: 'Nguyễn Hữu Duy',
      comment: review.comment,
      starRate: review.starRate,
    });
  });

  it('propagates database failures', async (): Promise<void> => {
    const error: Error = new Error('Database unavailable');
    find.mockRejectedValue(error);
    await expect(
      context.run({ user: currentUser }, (): Promise<ReviewResponeDto[]> =>
        service.getMyReview(),
      ),
    ).rejects.toBe(error);
  });

  it('validates a request with only comment and starRate and rejects client supplied userId', async (): Promise<void> => {
    const pipe: OrderedValidationPipe = new OrderedValidationPipe();
    const valid: ReviewRequestDto = new ReviewRequestDto();
    valid.comment = 'Phòng sạch';
    valid.starRate = 5;
    await expect(
      pipe.transform(valid, { type: 'body', metatype: ReviewRequestDto }),
    ).resolves.toMatchObject(valid);

    valid.starRate = 6;
    await expect(
      pipe.transform(valid, { type: 'body', metatype: ReviewRequestDto }),
    ).rejects.toMatchObject({
      response: { message: 'Số sao phải từ 1 đến 5' },
    });
    valid.starRate = 5;
    Reflect.set(valid, 'userId', currentUser.id);
    await expect(
      pipe.transform(valid, { type: 'body', metatype: ReviewRequestDto }),
    ).rejects.toMatchObject({
      response: { message: 'property userId should not exist' },
    });
  });
});
