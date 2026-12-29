import { Module } from '@nestjs/common'
import { TypeOrmModule } from '@nestjs/typeorm'
import { HousesModule } from '../houses/houses.module.ts'
import { LiveModule } from '../live/live.module.ts'
import { HousePeopleController } from './house-people.controller.ts'
import { Inspector } from './inspector.entity.ts'
import { InspectorsController } from './inspectors.controller.ts'
import { InspectorsService } from './inspectors.service.ts'
import { Invite } from './invite.entity.ts'
import { InvitesController } from './invites.controller.ts'
import { JoinRequest } from './join-request.entity.ts'
import { JoinsController } from './joins.controller.ts'
import { MyListingController } from './my-listing.controller.ts'
import { PeopleService } from './people.service.ts'

@Module({
  imports: [TypeOrmModule.forFeature([JoinRequest, Invite, Inspector]), HousesModule, LiveModule],
  controllers: [HousePeopleController, InvitesController, JoinsController, InspectorsController, MyListingController],
  providers: [PeopleService, InspectorsService],
  exports: [PeopleService],
})
export class PeopleModule {}
