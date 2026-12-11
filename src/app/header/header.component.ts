import {Component, OnDestroy, OnInit} from '@angular/core';
import {OidcSecurityService} from 'angular-auth-oidc-client';
import {MatIconModule} from "@angular/material/icon";
import {MatToolbarModule} from "@angular/material/toolbar";
import {NgForOf, NgIf} from "@angular/common";
import {MatButtonModule} from "@angular/material/button";
import {Router, RouterLink} from "@angular/router";
import {MatMenu, MatMenuItem, MatMenuTrigger} from "@angular/material/menu";
import {FormsModule} from "@angular/forms";
import {MatBadgeModule} from "@angular/material/badge";
import {NotificationService} from "../service/notification.service";
import {NotificationDto} from "../dto/notification-dto";
import {TimeAgoPipe} from "../pipes/time-ago.pipe";
import {ThemeService} from "../service/theme.service";

@Component({
    selector: 'app-header',
    templateUrl: './header.component.html',
    standalone: true,
    imports: [
        MatIconModule,
        MatToolbarModule,
        NgIf,
        NgForOf,
        MatButtonModule,
        RouterLink,
        MatMenuTrigger,
        MatMenu,
        MatMenuItem,
        FormsModule,
        MatBadgeModule,
        TimeAgoPipe
    ],
    styleUrls: ['./header.component.css']
})
export class HeaderComponent implements OnInit, OnDestroy {

    isAuthenticated: boolean = false;
    searchQuery: string = '';
    unreadCount: number = 0;
    notifications: NotificationDto[] = [];
    showNotifications: boolean = false;
    isDarkMode: boolean = false;
    userPicture: string = '';
    private pollInterval: any;

    constructor(private oidcSecurityService: OidcSecurityService,
                private router: Router,
                private notificationService: NotificationService,
                private themeService: ThemeService) {
        this.isDarkMode = this.themeService.isDarkMode();
    }

    ngOnInit(): void {
        this.oidcSecurityService.isAuthenticated$.subscribe(({isAuthenticated}) => {
            this.isAuthenticated = isAuthenticated;
            if (isAuthenticated) {
                this.loadUnreadCount();
                this.pollInterval = setInterval(() => {
                    this.loadUnreadCount();
                }, 30000);
                this.oidcSecurityService.userData$.subscribe(({userData}) => {
                    if (userData) {
                        this.userPicture = userData.picture || '';
                    }
                });
            }
        });
    }

    ngOnDestroy(): void {
        if (this.pollInterval) {
            clearInterval(this.pollInterval);
        }
    }

    loadUnreadCount(): void {
        this.notificationService.getUnreadCount().subscribe({
            next: (count) => {
                this.unreadCount = count;
            }
        });
    }

    onSearch(): void {
        if (this.searchQuery.trim()) {
            this.router.navigate(['/search'], {queryParams: {q: this.searchQuery.trim()}});
        }
    }

    toggleNotifications(): void {
        this.showNotifications = !this.showNotifications;
        if (this.showNotifications) {
            // Fetch every time it opens so new notifications show up without a page reload
            this.notificationService.getNotifications().subscribe({
                next: (notifications) => {
                    this.notifications = notifications;
                    this.unreadCount = notifications.filter(n => !n.read).length;
                }
            });
        }
    }

    markAllRead(): void {
        this.notificationService.markAllAsRead().subscribe({
            next: () => {
                this.unreadCount = 0;
                this.notifications.forEach(n => n.read = true);
            }
        });
    }

    onNotificationClick(notification: NotificationDto): void {
        if (!notification.read) {
            this.notificationService.markAsRead(notification.id).subscribe({
                next: () => {
                    notification.read = true;
                    this.unreadCount = Math.max(0, this.unreadCount - 1);
                }
            });
        }
        this.showNotifications = false;
        if (notification.videoId) {
            this.router.navigate(['/video-details', notification.videoId]);
        } else if (notification.actorId) {
            this.router.navigate(['/channel', notification.actorId]);
        }
    }

    toggleTheme(): void {
        this.themeService.toggleTheme();
        this.isDarkMode = this.themeService.isDarkMode();
    }

    login() {
        // prompt=login: always show the Auth0 login screen so you can pick an account,
        // instead of silently reusing an existing Auth0 session
        this.oidcSecurityService.authorize(undefined, {customParams: {prompt: 'login'}});
    }

    logOff() {
        // Revokes the refresh token, then redirects to Auth0's logout endpoint to end the
        // Auth0 session too (the Observable must be subscribed or nothing happens).
        this.oidcSecurityService.logoffAndRevokeTokens().subscribe({
            error: () => {
                this.oidcSecurityService.logoffLocal();
                window.location.href = '/';
            }
        });
    }
}
