"""Verification tests for Admin Dashboard, user activity/search audit logging, and strict tenant isolation."""

import uuid

from httpx import AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.security import get_password_hash
from app.db.models.user import User


async def _register_and_login(
    client: AsyncClient, email: str, password: str, display_name: str
) -> dict[str, str]:
    reg_res = await client.post(
        "/api/v1/auth/register",
        json={"email": email, "password": password, "display_name": display_name},
    )
    assert reg_res.status_code == 201
    login_res = await client.post(
        "/api/v1/auth/login",
        json={"email": email, "password": password},
    )
    assert login_res.status_code == 200
    token = login_res.json()["access_token"]
    return {"Authorization": f"Bearer {token}"}


async def test_admin_endpoints_reject_regular_users_and_track_actions(
    async_client: AsyncClient,
    db_session: AsyncSession,
) -> None:
    """Regular users must get 403 on admin routes while admins can inspect cross-user searches and actions."""
    # 1. Provision admin user directly in DB
    admin_email = f"admin_{uuid.uuid4().hex[:6]}@accessguard.ai"
    admin_password = "AdminStrongPassword!2026"
    admin_user = User(
        email=admin_email,
        password_hash=get_password_hash(admin_password),
        display_name="Platform Admin",
        is_active=True,
        role="admin",
    )
    db_session.add(admin_user)
    await db_session.commit()

    # 2. Create two isolated tenant users
    user_a_email = f"alice_{uuid.uuid4().hex[:6]}@example.com"
    user_b_email = f"bob_{uuid.uuid4().hex[:6]}@example.com"
    headers_a = await _register_and_login(async_client, user_a_email, "UserPass123!", "Alice")
    headers_b = await _register_and_login(async_client, user_b_email, "UserPass123!", "Bob")

    # 3. User A creates a project and performs a knowledge search + assistant query
    proj_a_res = await async_client.post(
        "/api/v1/projects",
        headers=headers_a,
        json={"name": "Alice Commerce", "base_domain": "alice-shop.example.com"},
    )
    assert proj_a_res.status_code == 201
    proj_a_id = proj_a_res.json()["id"]

    search_a_res = await async_client.post(
        "/api/v1/knowledge/search",
        headers=headers_a,
        json={"query": "color contrast minimum", "retrieval_mode": "lexical", "limit": 5},
    )
    assert search_a_res.status_code == 200

    chat_a_res = await async_client.post(
        "/api/v1/assistant/chat",
        headers=headers_a,
        json={"project_id": proj_a_id, "message": "What contrast rules fail most often?"},
    )
    assert chat_a_res.status_code == 200

    # 4. User B performs a distinct search and MUST NOT see User A's project
    list_b_projs = await async_client.get("/api/v1/projects", headers=headers_b)
    assert list_b_projs.status_code == 200
    assert list_b_projs.json()["total"] == 0

    forbidden_proj = await async_client.get(f"/api/v1/projects/{proj_a_id}", headers=headers_b)
    assert forbidden_proj.status_code == 404

    search_b_res = await async_client.post(
        "/api/v1/knowledge/search",
        headers=headers_b,
        json={"query": "keyboard tabindex focus trap", "retrieval_mode": "lexical", "limit": 5},
    )
    assert search_b_res.status_code == 200

    # 5. Regular users must receive 403 on all Admin Console routes
    for path in ("/api/v1/admin/overview", "/api/v1/admin/users", "/api/v1/admin/activities"):
        denied = await async_client.get(path, headers=headers_a)
        assert denied.status_code == 403

    # 6. Admin authenticates and can audit both users' searches and actions
    admin_login = await async_client.post(
        "/api/v1/auth/login",
        json={"email": admin_email, "password": admin_password},
    )
    assert admin_login.status_code == 200
    assert admin_login.json()["user"]["role"] == "admin"
    admin_headers = {"Authorization": f"Bearer {admin_login.json()['access_token']}"}

    overview_res = await async_client.get("/api/v1/admin/overview", headers=admin_headers)
    assert overview_res.status_code == 200
    overview = overview_res.json()
    assert overview["total_users"] >= 3
    assert overview["total_searches"] >= 2
    assert overview["total_assistant_queries"] >= 1
    assert len(overview["daily_activity"]) == 14

    users_res = await async_client.get("/api/v1/admin/users", headers=admin_headers)
    assert users_res.status_code == 200
    users_by_email = {u["email"]: u for u in users_res.json()}
    assert users_by_email[user_a_email]["searches_count"] == 1
    assert users_by_email[user_a_email]["assistant_queries_count"] == 1
    assert users_by_email[user_b_email]["searches_count"] == 1

    activities_res = await async_client.get(
        "/api/v1/admin/activities",
        headers=admin_headers,
        params={"search": "contrast"},
    )
    assert activities_res.status_code == 200
    matched_queries = [item["search_query"] for item in activities_res.json()["items"]]
    assert any(q == "color contrast minimum" for q in matched_queries)

    # 7. Admin cannot deactivate self, but can deactivate User B
    self_suspend = await async_client.patch(
        f"/api/v1/admin/users/{admin_user.id}/status",
        headers=admin_headers,
        json={"is_active": False},
    )
    assert self_suspend.status_code == 403

    bob_id = users_by_email[user_b_email]["id"]
    suspend_bob = await async_client.patch(
        f"/api/v1/admin/users/{bob_id}/status",
        headers=admin_headers,
        json={"is_active": False},
    )
    assert suspend_bob.status_code == 200
    assert suspend_bob.json()["is_active"] is False
