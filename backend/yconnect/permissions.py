"""Role-based permission classes for Y-Connect API."""
from rest_framework.permissions import BasePermission
from yconnect.models import Role


class IsOperator(BasePermission):
    """Allow access to Operators and Admins."""
    def has_permission(self, request, view):
        return request.user.role in (Role.OPERATOR, Role.ADMIN)


class IsSupervisor(BasePermission):
    """Allow access to Supervisors and Admins."""
    def has_permission(self, request, view):
        return request.user.role in (Role.SUPERVISOR, Role.ADMIN)


class IsAdmin(BasePermission):
    """Allow access to Admins only."""
    def has_permission(self, request, view):
        return request.user.role == Role.ADMIN


class IsSupport(BasePermission):
    """Allow access to Support staff and Admins."""
    def has_permission(self, request, view):
        return request.user.role in (Role.SUPPORT, Role.ADMIN)


class IsSupervisorOrSupport(BasePermission):
    """Allow access to Supervisors, Support, and Admins."""
    def has_permission(self, request, view):
        return request.user.role in (Role.SUPERVISOR, Role.SUPPORT, Role.ADMIN)
