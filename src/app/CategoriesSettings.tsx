import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";

import { categoriesQuery, categoryKeys, createCategory } from "../categories/queries";
import { CategoryForm, CategoryName, type Category } from "../categories/ui";
import { t } from "../shared/i18n";
import {
  Chip,
  Section,
  Table,
  TableHead,
  TableHeadName,
  TableHeadNumber,
  TableCell,
  TableHeadCell,
  TableNumber,
  TableRow,
} from "../shared/self";
import { QueryRoot } from "./QueryRoot";

export type CategoriesSettingsProps = {
  categories: Category[];
  counts: Readonly<Record<string, number>>;
};

export function CategoriesSettings({ categories, counts }: CategoriesSettingsProps) {
  return (
    <QueryRoot seed={[[categoriesQuery().queryKey, categories]]}>
      <Categories counts={counts} />
    </QueryRoot>
  );
}

function Categories({ counts }: { counts: Readonly<Record<string, number>> }) {
  const queryClient = useQueryClient();
  const categories = useQuery(categoriesQuery());
  const [formKey, setFormKey] = useState(0);
  const create = useMutation({
    mutationFn: createCategory,
    onSuccess: async () => {
      setFormKey((key) => key + 1);
      await queryClient.invalidateQueries({ queryKey: categoryKeys.all });
    },
  });
  const list = categories.data ?? [];

  return (
    <Section title={t("categories.title")} titleId="categories-heading" data-categories-settings>
      {list.length === 0 ? (
        <p className="muted">{t("categories.empty")}</p>
      ) : (
        <Table columns={2} frame="on-sheet">
          <TableHead>
            <TableHeadName>{t("categories.name")}</TableHeadName>
            <TableHeadCell>{t("categories.kind")}</TableHeadCell>
            <TableHeadNumber>{t("categories.transactions")}</TableHeadNumber>
          </TableHead>
          <tbody>
            {list.map((category) => {
              const used = counts[category.id] ?? 0;
              return (
                <TableRow
                  key={category.id}
                  data-category={category.id}
                  name={
                    <span className="row-name">
                      <CategoryName categoryId={category.id}>{category.name}</CategoryName>
                      {used === 0 ? <Chip tone="warning">{t("categories.unused")}</Chip> : null}
                    </span>
                  }
                >
                  <TableCell content="secondary">
                    {t(`categories.kinds.${category.kind}`)}
                  </TableCell>
                  <TableNumber>{used}</TableNumber>
                </TableRow>
              );
            })}
          </tbody>
        </Table>
      )}
      <div>
        <CategoryForm
          key={formKey}
          onSubmit={(category) => create.mutate(category)}
          pending={create.isPending}
          error={create.error?.message}
        />
      </div>
    </Section>
  );
}
