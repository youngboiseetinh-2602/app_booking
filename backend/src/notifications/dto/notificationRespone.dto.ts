export class NotificationResponeDto {
  id!: string;
  senderId!: string;
  senderName!: string;
  receiverId!: string | null;
  receiverName!: string | null;
  title!: string;
  message!: string;
  createdAt!: Date;
}
