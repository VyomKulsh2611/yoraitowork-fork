import { describe, expect, test } from "bun:test"
import { gatewayProviderAuthPresentationForFeature, presentOpencodeSessionError } from "../src/react-app/domains/session/sync/session-error"

const requestId = "req_01j-gateway-auth"

function gatewayFailure(code: "provider_authentication_failed" | "provider_permission_denied", message: string) {
  return {
    name: "APIError",
    data: {
      statusCode: code === "provider_authentication_failed" ? 401 : 403,
      message,
      responseHeaders: { "x-openwork-request-id": requestId },
      responseBody: JSON.stringify({ error: {
        source: "openwork_gateway", code, message, provider_id: "ipr_fixture",
      } }),
    },
  }
}

describe("AI Gateway provider credential failures", () => {
  test("shows organization-admin action and a copyable request ID after a rejected org credential", () => {
    const presentation = presentOpencodeSessionError(gatewayFailure(
      "provider_authentication_failed",
      "Acme rejected your organization's API credential. Ask your administrator to check the Acme connection in AI Gateway.",
    ))
    expect(presentation.kind).toBe("gateway-provider-authentication-failed")
    expect(presentation.description).toBe("Acme rejected your organization's API credential. Ask your administrator to check the Acme connection in AI Gateway.")
    expect(presentation.technicalDetails).toContain(`Request ID: ${requestId}`)
    expect(presentation.connectUrl).toBeUndefined()
  })

  test("classifies a provider permission denial without offering local provider settings", () => {
    const presentation = presentOpencodeSessionError(gatewayFailure(
      "provider_permission_denied",
      "Acme denied access for your organization's provider credential. Ask your administrator to check the Acme connection in AI Gateway.",
    ))
    expect(presentation.kind).toBe("gateway-provider-permission-denied")
    expect(presentation.description).toContain("Ask your administrator")
    expect(presentation.connectUrl).toBeUndefined()
  })

  test("turning the feature off restores the previous recovery copy and hides the request ID", () => {
    const presentation = presentOpencodeSessionError(gatewayFailure(
      "provider_authentication_failed",
      "Acme rejected your organization's API credential. Ask your administrator to check the Acme connection in AI Gateway.",
    ))
    const disabled = gatewayProviderAuthPresentationForFeature(presentation, false)
    expect(disabled.kind).toBe("provider-credentials")
    expect(disabled.title).toBe("Check your model connection")
    expect(disabled.description).toBe("Update your connection in model settings.")
    expect(disabled.technicalDetails).not.toContain(requestId)
    expect(gatewayProviderAuthPresentationForFeature(presentation, true)).toEqual(presentation)
  })

  test("leaves personal-provider API key copy unchanged", () => {
    const presentation = presentOpencodeSessionError({
      name: "APIError",
      data: { statusCode: 401, message: "Invalid API key", responseBody: JSON.stringify({ error: { message: "Invalid API key", code: "invalid_api_key" } }) },
    })
    expect(presentation.kind).toBe("provider-credentials")
    expect(presentation.title).toBe("Your API key wasn’t accepted")
    expect(presentation.description).toBe("Check or replace your API key in model settings.")
  })
})

describe("the engine's health check of a local helper it is still starting", () => {
  // Seen on a first run of the installed 0.1.0-alpha.10 on Windows; the engine retried for about 80 s.
  const message = 'health resp: Get "http://127.0.0.1:62998/health": dial tcp 127.0.0.1:62998: connectex: No connection could be made because the target machine actively refused it.'

  test("reads as the engine reconnecting, not as a raw network error", () => {
    const shown = presentOpencodeSessionError({ name: "APIError", data: { message } })
    expect(shown.kind).toBe("provider-connection-dropped")
    expect(shown.title).not.toContain("connectex")
  })

  test("a refused workspace server and a refused remote provider keep their own readings", () => {
    expect(presentOpencodeSessionError({ name: "UnknownError", data: { message: "openwork:desktop connect ECONNREFUSED 127.0.0.1:4096" } }).kind).toBe("workspace-unavailable")
    expect(presentOpencodeSessionError({ name: "UnknownError", data: { message: "Unable to connect. Is the computer able to access the url? ConnectionRefused api.example.com" } }).kind).toBe("provider-unreachable")
  })
})
