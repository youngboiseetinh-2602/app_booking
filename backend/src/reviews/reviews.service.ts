import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { AuthenticationContext } from '@nestjs/authentication';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, type UpdateResult } from 'typeorm';
import type { AuthenticatedUser } from '../auth/interfaces/authenticated-user.interface';
import { Review } from './entities/review.entity';
import { ReviewResponeDto } from './dto/reviewRespone.dto';
import { Hotel } from '../hotels/entities/hotel.entity';
import { ReviewRequestDto } from './dto/reviewRequest.dto';
import { calculatePaginationOffset } from '../common/utils/pagination.util';

@Injectable()
export class ReviewsService {
  constructor(
    @InjectRepository(Review)
    private readonly reviewsRepository: Repository<Review>,
    private readonly authenticationContext: AuthenticationContext<AuthenticatedUser>,
    @InjectRepository(Hotel)
    private readonly hotelsRepository: Repository<Hotel>,
  ) {}

  async updateReview(reviewId: string, dto: ReviewRequestDto): Promise<string> {
    const currentUser: AuthenticatedUser =
      this.authenticationContext.requireUser();

    const review: Review | null = await this.reviewsRepository.findOneBy({
      id: reviewId,
    });
    if (review === null) {
      throw new NotFoundException('Không tìm thấy bài đánh giá');
    }
    if (review.userId !== currentUser.id) {
      throw new ForbiddenException(
        'Bạn chỉ được sửa bài đánh giá của chính mình',
      );
    }

    const updateData: ReviewRequestDto = new ReviewRequestDto();
    updateData.comment = dto.comment;
    updateData.starRate = dto.starRate;

    // Kiểm tra chủ bài ngay trong UPDATE và không tạo lại bài đã bị xóa đồng thời.
    const updateResult: UpdateResult = await this.reviewsRepository.update(
      { id: reviewId, userId: currentUser.id },
      updateData,
    );
    if (updateResult.affected !== 1) {
      throw new NotFoundException(
        'Không tìm thấy bài đánh giá của bạn để cập nhật',
      );
    }

    return 'Cập nhật đánh giá thành công';
  }

  async createReview(hotelId: string, dto: ReviewRequestDto): Promise<string> {
    const currentUser: AuthenticatedUser =
      this.authenticationContext.requireUser();

    const hotelExists: boolean = await this.hotelsRepository.existsBy({
      id: hotelId,
    });
    if (!hotelExists) {
      throw new NotFoundException('Không tìm thấy khách sạn');
    }

    // Chỉ lấy người viết từ context, không nhận userId từ client.
    const review: Review = new Review();
    review.userId = currentUser.id;
    review.hotelId = hotelId;
    review.comment = dto.comment;
    review.starRate = dto.starRate;
    await this.reviewsRepository.save(review);

    return 'Tạo đánh giá thành công';
  }

  async getAllReview(
    hotelId: string,
    page: number = 1,
  ): Promise<ReviewResponeDto[]> {
    const pageSize: number = 10;
    const offset: number = calculatePaginationOffset(page, pageSize);

    const hotelExists: boolean = await this.hotelsRepository.existsBy({
      id: hotelId,
    });
    if (!hotelExists) {
      throw new NotFoundException('Không tìm thấy khách sạn');
    }

    // Chỉ lấy dữ liệu của khách sạn được chọn và giới hạn ngay tại database.
    const reviews: Review[] = await this.reviewsRepository.find({
      where: { hotelId: hotelId },
      relations: { hotel: true, user: true },
      select: {
        id: true,
        hotelId: true,
        comment: true,
        starRate: true,
        hotel: { name: true },
        user: { fullName: true },
      },
      order: { id: 'DESC' },
      skip: offset,
      take: pageSize,
    });
    if (reviews.length === 0) {
      throw new NotFoundException('Không có đánh giá nào ở trang này');
    }

    const responses: ReviewResponeDto[] = [];
    for (const review of reviews) {
      const response: ReviewResponeDto = new ReviewResponeDto();
      response.id = review.id;
      response.hotelId = review.hotelId;
      response.hotelName = review.hotel.name;
      response.reviewerName = review.user.fullName;
      response.comment = review.comment;
      response.starRate = review.starRate;
      responses.push(response);
    }

    return responses;
  }

  async getMyReview(page: number = 1): Promise<ReviewResponeDto[]> {
    // 1. Lấy người đăng nhập từ context.
    const currentUser: AuthenticatedUser =
      this.authenticationContext.requireUser();

    const pageSize: number = 10;
    const offset: number = calculatePaginationOffset(page, pageSize);

    // 2. Chỉ lấy một trang đánh giá của người đăng nhập.
    const reviews: Review[] = await this.reviewsRepository.find({
      where: { userId: currentUser.id },
      relations: { hotel: true, user: true },
      select: {
        id: true,
        hotelId: true,
        userId: true,
        comment: true,
        starRate: true,
        hotel: { name: true },
        user: { fullName: true },
      },
      order: { id: 'DESC' },
      skip: offset,
      take: pageSize,
    });

    if (reviews.length === 0) {
      throw new NotFoundException('Không có đánh giá nào của bạn ở trang này');
    }

    // 3. Map ID, comment, số sao và tên hiển thị sang DTO.
    const responses: ReviewResponeDto[] = [];

    for (const review of reviews) {
      const response: ReviewResponeDto = new ReviewResponeDto();
      response.id = review.id;
      response.hotelId = review.hotelId;
      response.hotelName = review.hotel.name;
      response.reviewerName = review.user.fullName;
      response.comment = review.comment;
      response.starRate = review.starRate;
      responses.push(response);
    }

    return responses;
  }
}
