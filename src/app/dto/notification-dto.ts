export interface NotificationDto {
    id: string;
    message: string;
    videoId: string;
    videoThumbnail: string;
    type: string;
    actorId?: string;
    actorPicture?: string;
    read: boolean;
    createdAt: string;
}
