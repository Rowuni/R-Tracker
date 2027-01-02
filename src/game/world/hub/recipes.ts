import type { Recipe } from '../sectors';
import { HOME_RECIPES } from './home';
import { PLAZA_RECIPES } from './plaza';

export const HUB_RECIPES: readonly Recipe[] = [...Object.values(PLAZA_RECIPES), ...Object.values(HOME_RECIPES)].flat();
