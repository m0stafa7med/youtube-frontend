import {Component, OnDestroy, OnInit} from '@angular/core';
import {combineLatest, distinctUntilChanged, forkJoin, map, of, catchError, Subscription} from 'rxjs';
import {VideoDto} from '../dto/video-dto';
import {ActivatedRoute, Router} from "@angular/router";
import {VideoService} from "../service/video.service";
import {UserService} from "../service/user.service";
import {MatSnackBar} from "@angular/material/snack-bar";
import {PlaylistService} from "../service/playlist.service";
import {ReportService} from "../service/report.service";
import {PlaylistDto} from "../dto/playlist-dto";
import {ReportDto} from "../dto/report-dto";
import {OidcSecurityService} from 'angular-auth-oidc-client';

@Component({
    selector: 'app-video-detail',
    templateUrl: './video-detail.component.html',
    styleUrls: ['./video-detail.component.css'],
    standalone: false
})
export class VideoDetailComponent implements OnInit, OnDestroy {

    videoId!: string;
    videoUrl!: string;
    videoTitle!: string;
    videoDescription!: string;
    tags: Array<string> = [];
    videoAvailable: boolean = false;
    likeCount: number = 0;
    dislikeCount: number = 0;
    viewCount: number = 0;
    showSubscribeButton: boolean = true;
    showUnSubscribeButton: boolean = false;

    videoUserId: string = '';
    userFullName: string = '';
    userPicture: string = '';
    subscriberCount: number = 0;
    createdAt: string = '';
    currentUserId: string = '';
    isOwner: boolean = false;

    showReportMenu: boolean = false;
    upNextVideos: VideoDto[] = [];
    upNextLoaded: boolean = false;
    private routeSubscription?: Subscription;
    showPlaylistMenu: boolean = false;
    userPlaylists: PlaylistDto[] = [];
    isAuthenticated: boolean = false;
    showCreatePlaylist: boolean = false;
    newPlaylistName: string = '';
    playlistsLoaded: boolean = false;

    constructor(private activatedRoute: ActivatedRoute,
                private videoService: VideoService,
                private userService: UserService,
                private matSnackBar: MatSnackBar,
                private router: Router,
                private playlistService: PlaylistService,
                private reportService: ReportService,
                private oidcSecurityService: OidcSecurityService) {
        // Reload whenever the video id in the URL changes (e.g. clicking an "Up next" video,
        // which reuses this component) or the login state changes.
        this.routeSubscription = combineLatest([
            this.activatedRoute.paramMap.pipe(map(params => params.get('videoId') as string), distinctUntilChanged()),
            this.oidcSecurityService.isAuthenticated$.pipe(map(({isAuthenticated}) => isAuthenticated), distinctUntilChanged())
        ]).subscribe(([videoId, isAuthenticated]) => {
            const videoChanged = videoId !== this.videoId;
            this.videoId = videoId;
            this.isAuthenticated = isAuthenticated;
            if (videoChanged) {
                window.scrollTo({top: 0});
            }
            this.loadVideo(videoChanged);
        });
    }

    ngOnDestroy(): void {
        this.routeSubscription?.unsubscribe();
    }

    /** Suggestions for the right column: same-category videos first, then the newest ones. */
    private loadUpNext(currentId: string, category: string) {
        this.upNextLoaded = false;
        const page = (category?: string, sort = 'createdAt') =>
            this.videoService.getAllVideosPaginated(0, 20, sort, category).pipe(
                map(response => (response?.content ?? []) as VideoDto[]),
                catchError(() => of([] as VideoDto[])));

        forkJoin([category ? page(category, 'viewCount') : of([] as VideoDto[]), page()])
            .subscribe(([sameCategory, newest]) => {
                if (currentId !== this.videoId) {
                    return; // user already moved to another video
                }
                const seen = new Set<string>([currentId]);
                this.upNextVideos = [...sameCategory, ...newest].filter(video => {
                    const show = !seen.has(video.id) && !!video.title && video.videoStatus !== 'PRIVATE';
                    seen.add(video.id);
                    return show;
                }).slice(0, 20);
                this.upNextLoaded = true;
            });
    }

    private loadVideo(loadSuggestions: boolean) {
        // Drop the old player/comments so they are re-created for the new video
        this.videoAvailable = false;
        this.isOwner = false;
        this.showSubscribeButton = true;
        this.showUnSubscribeButton = false;
        const videoId = this.videoId;
        this.videoService.getVideo(videoId).subscribe(data => {
            if (loadSuggestions) {
                this.loadUpNext(videoId, data.category);
            }
            this.videoUrl = data.videoUrl;
            this.videoTitle = data.title;
            this.videoDescription = data.description;
            this.tags = data.tags;
            this.videoAvailable = true;
            this.likeCount = data.likeCount;
            this.dislikeCount = data.dislikeCount;
            this.viewCount = data.viewCount;
            this.videoUserId = data.userId;
            this.userFullName = data.userFullName;
            this.userPicture = data.userPicture;
            this.createdAt = data.createdAt;
            this.userService.getCurrentUserId().subscribe(id => {
                this.currentUserId = id;
                this.isOwner = !!id && id === data.userId;
            });

            if (data.userId) {
                this.userService.getUserProfile(data.userId).subscribe(user => {
                    this.subscriberCount = user.subscriberCount;
                });
                // Use isAuthenticated instead of currentUserId to check subscribe status
                if (this.isAuthenticated && data.userId) {
                    this.userService.isSubscribed(data.userId).subscribe({
                        next: (subscribed) => {
                            this.showSubscribeButton = !subscribed;
                            this.showUnSubscribeButton = subscribed;
                        },
                        error: () => {}
                    });
                }
            }
        });
    }

    ngOnInit(): void {
    }

    likeVideo() {
        this.videoService.likeVideo(this.videoId).subscribe(data => {
            this.likeCount = data.likeCount;
            this.dislikeCount = data.dislikeCount;
        });
    }

    disLikeVideo() {
        this.videoService.disLikeVideo(this.videoId).subscribe(data => {
            this.likeCount = data.likeCount;
            this.dislikeCount = data.dislikeCount;
        });
    }

    subscribeToUser() {
        this.userService.subscribeToUser(this.videoUserId).subscribe(data => {
            this.showUnSubscribeButton = true;
            this.showSubscribeButton = false;
            this.subscriberCount++;
        });
    }

    unSubscribeToUser() {
        this.userService.unSubscribeUser(this.videoUserId).subscribe(data => {
            this.showUnSubscribeButton = false;
            this.showSubscribeButton = true;
            this.subscriberCount--;
        });
    }

    shareVideo(): void {
        const url = window.location.href;
        navigator.clipboard.writeText(url).then(() => {
            this.matSnackBar.open('Link copied to clipboard!', 'OK', {duration: 3000});
        });
    }

    deleteVideo(): void {
        this.videoService.deleteVideo(this.videoId).subscribe({
            next: () => {
                this.matSnackBar.open('Video deleted successfully', 'OK', {duration: 3000});
                this.router.navigate(['/']);
            },
            error: () => {
                this.matSnackBar.open('Failed to delete video', 'OK', {duration: 3000});
            }
        });
    }

    reportVideo(): void {
        const report: ReportDto = {
            id: '',
            targetId: this.videoId,
            targetType: 'VIDEO',
            reason: 'Inappropriate content',
            createdAt: ''
        };
        this.reportService.submitReport(report).subscribe({
            next: () => {
                this.matSnackBar.open('Video reported. Thank you for your feedback.', 'OK', {duration: 3000});
                this.showReportMenu = false;
            },
            error: () => {
                this.matSnackBar.open('Failed to report video', 'OK', {duration: 3000});
            }
        });
    }

    togglePlaylistMenu(): void {
        this.showPlaylistMenu = !this.showPlaylistMenu;
        if (this.showPlaylistMenu && !this.playlistsLoaded && this.isAuthenticated) {
            this.playlistService.getMyPlaylists().subscribe({
                next: (playlists) => {
                    this.userPlaylists = playlists;
                    this.playlistsLoaded = true;
                }
            });
        }
    }

    addToPlaylist(playlistId: string): void {
        this.playlistService.addVideoToPlaylist(playlistId, this.videoId).subscribe({
            next: () => {
                this.matSnackBar.open('Added to playlist', 'OK', {duration: 3000});
                this.showPlaylistMenu = false;
            },
            error: () => {
                this.matSnackBar.open('Failed to add to playlist', 'OK', {duration: 3000});
            }
        });
    }

    createPlaylistAndAdd(): void {
        if (!this.newPlaylistName.trim()) return;
        const playlist: PlaylistDto = {
            id: '',
            name: this.newPlaylistName,
            description: '',
            userId: '',
            videoIds: [],
            visibility: 'PUBLIC',
            createdAt: ''
        };
        this.playlistService.createPlaylist(playlist).subscribe({
            next: (created) => {
                this.userPlaylists.push(created);
                this.newPlaylistName = '';
                this.showCreatePlaylist = false;
                // Auto-add current video to the new playlist
                this.playlistService.addVideoToPlaylist(created.id, this.videoId).subscribe({
                    next: () => {
                        this.matSnackBar.open('Created playlist and added video', 'OK', {duration: 3000});
                        this.showPlaylistMenu = false;
                    }
                });
            },
            error: () => {
                this.matSnackBar.open('Failed to create playlist', 'OK', {duration: 3000});
            }
        });
    }
}
