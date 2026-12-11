import {Injectable} from '@angular/core';
import {HttpClient} from "@angular/common/http";
import {catchError, map, Observable, of, shareReplay, switchMap, take, tap} from "rxjs";
import {OidcSecurityService} from "angular-auth-oidc-client";
import {environment} from "../../environments/environment";
import {UserDto} from "../dto/user-dto";
import {VideoDto} from "../dto/video-dto";

@Injectable({
    providedIn: 'root'
})
export class UserService {
    private userId: string = '';
    private currentUserId$?: Observable<string>;

    constructor(private httpClient: HttpClient,
                private oidcSecurityService: OidcSecurityService) {
    }

    /**
     * The logged-in user's id ('' when logged out). Unlike getUserId(), this still works after a
     * page refresh: it asks the backend once and caches the answer.
     */
    getCurrentUserId(): Observable<string> {
        if (this.userId) {
            return of(this.userId);
        }
        if (!this.currentUserId$) {
            this.currentUserId$ = this.oidcSecurityService.isAuthenticated$.pipe(
                take(1),
                switchMap(({isAuthenticated}) => isAuthenticated
                    ? this.registerUser().pipe(catchError(() => of('')))
                    : of('')),
                tap(id => {
                    if (!id) {
                        this.currentUserId$ = undefined; // retry next time, e.g. after logging in
                    }
                }),
                shareReplay(1)
            );
        }
        return this.currentUserId$;
    }

    subscribeToUser(userId: string): Observable<boolean> {
        return this.httpClient.post<boolean>(`${environment.apiUrl}/user/subscribe/${userId}`, null);
    }

    isSubscribed(userId: string): Observable<boolean> {
        return this.httpClient.get<boolean>(`${environment.apiUrl}/user/subscribe/${userId}/status`);
    }

    unSubscribeUser(userId: string): Observable<boolean> {
        return this.httpClient.post<boolean>(`${environment.apiUrl}/user/unSubscribe/${userId}`, null);
    }

    registerUser(): Observable<string> {
        return this.httpClient.get(`${environment.apiUrl}/user/register`, {responseType: "text"})
            .pipe(tap(data => {
                this.userId = data;
            }));
    }

    getUserId(): string {
        return this.userId;
    }

    getUserProfile(userId: string): Observable<UserDto> {
        return this.httpClient.get<UserDto>(`${environment.apiUrl}/user/${userId}`);
    }

    getUserVideos(userId: string): Observable<Array<VideoDto>> {
        return this.httpClient.get<Array<VideoDto>>(`${environment.apiUrl}/user/${userId}/videos`);
    }
}
