import { Body, Controller, Get, Param, Patch, Post } from '@nestjs/common';
import { ConfigsService } from './configs.service';

@Controller('configs')
export class ConfigsController {
  constructor(private readonly configs: ConfigsService) {}
  @Get() list() { return this.configs.list(); }
  @Post() create(@Body() body: any) { return this.configs.create(body); }
  @Patch(':id') update(@Param('id') id: string, @Body() body: any) { return this.configs.update(id, body); }
  @Post(':id/clone') clone(@Param('id') id: string) { return this.configs.clone(id); }
}