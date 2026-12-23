import { afterEach, describe, expect, it, vi } from "vitest"

import type { UserSettings } from "../supabase/functions/_shared/settings.ts"
import { applySettingsUpdate } from "../supabase/functions/user-settings/applySettingsUpdate.ts"

const STORED: UserSettings = {
  github: null,
  odooInstances: [
    {
      index: 2,
      label: "Edoo IT",
      url: "https://www.edoo-it.com",
      db: "edoo",
      login: "me@company.com",
      apiKey: "stored-secret",
    },
  ],
}

function updateWith(changes: Record<string, string>) {
  return {
    github: null,
    odooInstances: [
      {
        index: 2 as const,
        label: "Edoo IT",
        url: "https://www.edoo-it.com",
        db: "edoo",
        login: "me@company.com",
        apiKey: null,
        ...changes,
      },
    ],
  }
}

/** Makes Odoo answer the authentication with this user id (false: refused). */
function stubOdooAnswer(uid: number | false) {
  const fetchMock = vi.fn(async () =>
    Response.json({ jsonrpc: "2.0", id: 1, result: uid })
  )
  vi.stubGlobal("fetch", fetchMock)
  return fetchMock
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe("applySettingsUpdate", () => {
  it("keeps the stored key when the connection doesn't change", async () => {
    const saved = await applySettingsUpdate(STORED, updateWith({}))
    expect(saved.odooInstances[0].apiKey).toBe("stored-secret")
  })

  it("asks for the key again when the address changes", async () => {
    const fetchMock = stubOdooAnswer(7)
    await expect(
      applySettingsUpdate(
        STORED,
        updateWith({ url: "https://attacker.example.com" })
      )
    ).rejects.toThrow(/API key of Edoo IT again/)
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it.each([{ login: "someone@else.com" }, { db: "migrated" }])(
    "checks the stored key and keeps it when %o changes",
    async (changes) => {
      const fetchMock = stubOdooAnswer(7)
      const saved = await applySettingsUpdate(STORED, updateWith(changes))
      expect(saved.odooInstances[0]).toMatchObject({
        ...changes,
        apiKey: "stored-secret",
      })
      expect(fetchMock).toHaveBeenCalledOnce()
    }
  )

  it("refuses a new database that rejects the stored key", async () => {
    stubOdooAnswer(false)
    await expect(
      applySettingsUpdate(STORED, updateWith({ db: "migrated" }))
    ).rejects.toThrow(/Authentication failed on Edoo IT/)
  })
})
