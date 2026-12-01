import { SetMetadata } from '@nestjs/common';
import { ActorType } from './actor.types';

export const ALLOWED_ACTORS = 'allowedActors';
export const REQUIRED_PERMISSIONS = 'requiredPermissions';

/**
 * Restricts a route (or controller) to one or more actor types. A route with no @Actor
 * decorator defaults to `customer` only, so customer endpoints stay exactly as they are
 * and a vendor/driver/admin token can never reach them.
 *
 *   @Actor('vendor')                      // vendor owner or its employees
 *   @Actor('delivery_man')
 *   @Actor('admin')
 *   @Actor('vendor', 'vendor_employee')   // explicit
 */
export const Actor = (...actors: ActorType[]) =>
  SetMetadata(ALLOWED_ACTORS, actors);

/**
 * Requires the acting admin-staff or vendor-employee to hold ALL of these permission
 * codes (see common/auth/permissions.ts). Super admins and vendor owners bypass it.
 * Must be combined with @Actor for the actor type the permissions belong to.
 */
export const Permission = (...permissions: string[]) =>
  SetMetadata(REQUIRED_PERMISSIONS, permissions);
