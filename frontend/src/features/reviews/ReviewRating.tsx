import { Icon } from '../../components/Icon';

export function ReviewRating({ value }: { value: number }) {
  return <span className="review-score" role="img" aria-label={`${value} trên 5 sao`}>
    <span aria-hidden="true">{[1, 2, 3, 4, 5].map(star => <Icon key={star} name="star" size={17} className={star <= value ? 'review-star-filled' : 'review-star-empty'} />)}</span>
    <strong aria-hidden="true">{value}/5</strong>
  </span>;
}
