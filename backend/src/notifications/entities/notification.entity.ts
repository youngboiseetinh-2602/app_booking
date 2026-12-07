import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { User } from '../../users/entities/user.entity';

@Entity('notifications')
@Index('idx_notifications_sender_created', ['senderId', 'createdAt', 'id'])
@Index('idx_notifications_receiver_created', ['receiverId', 'createdAt', 'id'])
export class Notification {
  @PrimaryGeneratedColumn('uuid', {
    primaryKeyConstraintName: 'PK_notifications',
  })
  id!: string;

  @Column({ type: 'uuid', nullable: false })
  senderId!: string;

  @Column({ type: 'uuid', nullable: true })
  receiverId!: string | null;

  @Column({ type: 'varchar', length: 255, nullable: false })
  title!: string;

  @Column({ type: 'text', nullable: false })
  message!: string;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt!: Date;

  @ManyToOne(() => User, { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({
    name: 'senderId',
    foreignKeyConstraintName: 'FK_notifications_sender',
  })
  sender!: User;

  @ManyToOne(() => User, { nullable: true, onDelete: 'RESTRICT' })
  @JoinColumn({
    name: 'receiverId',
    foreignKeyConstraintName: 'FK_notifications_receiver',
  })
  receiver!: User | null;
}
