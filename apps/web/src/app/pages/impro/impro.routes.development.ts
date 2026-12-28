import type { Routes } from '@angular/router'
import { catalogue } from './impro-catalogue'
import { IMPRO_CATALOGUE, ImproPage } from './impro-page'

export const improRoutes: Routes = [{
  path: '',
  component: ImproPage,
  providers: [{ provide: IMPRO_CATALOGUE, useValue: catalogue }],
}]
