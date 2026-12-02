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
} from '@nestjs/common';
import { Authenticate, Public } from '@nestjs/authentication';
import { ReviewsService } from './reviews.service';
import type { ReviewResponeDto } from './dto/reviewRespone.dto';
import { ReviewRequestDto } from './dto/reviewRequest.dto';
import { OrderedValidationPipe } from '../common/pipes/ordered-validation.pipe';

@Public()
@Controller('reviews')
export class ReviewsController {
  constructor(private readonly reviewsService: ReviewsService) {}

  @Authenticate()
  @Patch(':reviewId')
  updateReview(
    @Param('reviewId', new ParseUUIDPipe()) reviewId: string,
    @Body(new OrderedValidationPipe()) dto: ReviewRequestDto,
  ): Promise<string> {
    return this.reviewsService.updateReview(reviewId, dto);
  }

  @Authenticate()
  @Post('hotel/:hotelId')
  createReview(
    @Param('hotelId', new ParseUUIDPipe()) hotelId: string,
    @Body(new OrderedValidationPipe()) dto: ReviewRequestDto,
  ): Promise<string> {
    return this.reviewsService.createReview(hotelId, dto);
  }

  @Public()
  @Get('hotel/:hotelId')
  getAllReview(
    @Param('hotelId', new ParseUUIDPipe()) hotelId: string,
    @Query('page', new DefaultValuePipe(1), new ParseIntPipe()) page: number,
  ): Promise<ReviewResponeDto[]> {
    return this.reviewsService.getAllReview(hotelId, page);
  }

  @Authenticate()
  @Get('me')
  getMyReview(
    @Query('page', new DefaultValuePipe(1), new ParseIntPipe()) page: number,
  ): Promise<ReviewResponeDto[]> {
    return this.reviewsService.getMyReview(page);
  }
}
