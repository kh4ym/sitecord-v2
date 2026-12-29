import { Controller, Get, Query } from '@nestjs/common'
import { InspectorsService } from './inspectors.service.ts'

@Controller('inspectors')
export class InspectorsController {
  constructor(private readonly inspectors: InspectorsService) {}

  @Get()
  search(@Query('city') city?: unknown) {
    return this.inspectors.search(String(city ?? ''))
  }
}
