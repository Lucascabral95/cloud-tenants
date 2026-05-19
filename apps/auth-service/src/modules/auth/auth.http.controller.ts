import { Body, Controller, Get, Headers, Param, Post, Req, Res } from "@nestjs/common";
import { AuthHttpError, AuthService, AuthUnauthorizedError } from "./auth.service";

type HttpRequest = {
  ip?: string;
  get(name: string): string | undefined;
};

type HttpResponse = {
  status(code: number): HttpResponse;
  json(body: unknown): unknown;
  send(): unknown;
};

@Controller("internal/auth")
export class AuthHttpController {
  constructor(private readonly authService: AuthService) {}

  @Post("register-company")
  async registerCompany(@Body() body: unknown, @Headers("idempotency-key") idempotencyKey: string | undefined, @Res() response: HttpResponse) {
    try {
      const result = await this.authService.registerCompany(body, idempotencyKey);
      return response.status(202).json(result);
    } catch (error) {
      return writeAuthError(response, error);
    }
  }

  @Post("onboarding-owner")
  async createOnboardingOwner(@Body() body: unknown, @Res() response: HttpResponse) {
    try {
      return response.status(200).json(await this.authService.createOnboardingOwner(body));
    } catch (error) {
      return writeAuthError(response, error);
    }
  }

  @Post("onboarding-owner/compensate")
  async compensateOnboardingOwner(@Body() body: unknown, @Res() response: HttpResponse) {
    try {
      return response.status(200).json(await this.authService.compensateOnboardingOwner(body));
    } catch (error) {
      return writeAuthError(response, error);
    }
  }

  @Post("onboarding-owner/activate")
  async activateOnboardingOwner(@Body() body: unknown, @Res() response: HttpResponse) {
    try {
      return response.status(200).json(await this.authService.activateOnboardingOwner(body));
    } catch (error) {
      return writeAuthError(response, error);
    }
  }

  @Post("login")
  async login(@Body() body: unknown, @Req() request: HttpRequest, @Res() response: HttpResponse) {
    try {
      return response.status(200).json(
        await this.authService.login(body, {
          ipAddress: request.ip ?? null,
          userAgent: request.get("user-agent") ?? null
        })
      );
    } catch (error) {
      return writeAuthError(response, error);
    }
  }

  @Post("refresh")
  async refresh(@Body() body: unknown, @Req() request: HttpRequest, @Res() response: HttpResponse) {
    try {
      return response.status(200).json(
        await this.authService.refresh(body, {
          ipAddress: request.ip ?? null,
          userAgent: request.get("user-agent") ?? null
        })
      );
    } catch (error) {
      return writeAuthError(response, error);
    }
  }

  @Post("logout")
  async logout(@Body() body: unknown, @Res() response: HttpResponse) {
    try {
      await this.authService.logout(body);
      return response.status(204).send();
    } catch (error) {
      return writeAuthError(response, error);
    }
  }

  @Get("me")
  async me(@Headers("authorization") authorization: string | undefined, @Res() response: HttpResponse) {
    try {
      return response.status(200).json(await this.authService.getIdentity(readBearerToken(authorization)));
    } catch (error) {
      return writeAuthError(response, error);
    }
  }

  @Get("onboarding-status/:sagaId")
  onboardingStatus(@Param("sagaId") sagaId: string, @Res() response: HttpResponse) {
    return response.status(200).json({
      saga_id: sagaId,
      saga_type: "TENANT_ONBOARDING",
      status: "COMPLETED",
      steps: [
        { name: "create_tenant", status: "COMPLETED", attempts: 1, error_message: "" },
        { name: "create_owner", status: "COMPLETED", attempts: 1, error_message: "" }
      ]
    });
  }
}

function readBearerToken(authorization: string | undefined): string {
  const prefix = "Bearer ";
  if (!authorization?.startsWith(prefix)) {
    throw new AuthUnauthorizedError("Authentication is required.");
  }

  return authorization.slice(prefix.length);
}

function writeAuthError(response: HttpResponse, error: unknown) {
  const status = error instanceof AuthUnauthorizedError ? 401 : error instanceof AuthHttpError ? error.status : 500;
  const code = error instanceof AuthHttpError ? error.code : "AUTH_SERVICE_ERROR";
  const message = error instanceof Error ? error.message : "Authentication service failed.";

  return response.status(status).json({
    code,
    message,
    correlation_id: "auth-service"
  });
}
