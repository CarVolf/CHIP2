import {
  Button as MedusaButton,
  DropdownMenu as MedusaDropdownMenu,
  IconButton as MedusaIconButton,
  Input as MedusaInput,
  Select as MedusaSelect,
  clx,
} from "@medusajs/ui"
import { forwardRef, type ComponentPropsWithoutRef, type ElementRef } from "react"

/*
 * Medusa form controls with the dashboard's shared sizing: every control is
 * 40px tall (h-10) and every control uses a 6px corner radius (rounded-md). Import these
 * instead of the @medusajs/ui ones so the app stays consistent.
 * (Medusa's clx uses tailwind-merge, so h-10 replaces each size's own height.)
 */

/** Shared control height. */
export const CONTROL_HEIGHT = "h-10"

export const Button = forwardRef<ElementRef<typeof MedusaButton>, ComponentPropsWithoutRef<typeof MedusaButton>>(({ className, size, ...props }, ref) => (
  <MedusaButton ref={ref} size={size === "xlarge" ? "xlarge" : "base"} className={clx(CONTROL_HEIGHT, "rounded-md px-4", className)} {...props} />
))
Button.displayName = "Button"

/**
 * 40px circle. The 2xsmall/xsmall sizes stay as they are: they are inline icon
 * actions inside badges and cards, where a 40px target would break the layout.
 */
export const IconButton = forwardRef<ElementRef<typeof MedusaIconButton>, ComponentPropsWithoutRef<typeof MedusaIconButton>>(({ className, size, ...props }, ref) => {
  const inline = size === "2xsmall" || size === "xsmall"
  return <MedusaIconButton ref={ref} size={inline ? size : "large"} className={clx("rounded-md", className)} {...props} />
})
IconButton.displayName = "IconButton"

export const Input = forwardRef<ElementRef<typeof MedusaInput>, ComponentPropsWithoutRef<typeof MedusaInput>>(({ className, size: _size, ...props }, ref) => (
  // Medusa sizes the search/password icon boxes for 32px fields; widen them to 40px.
  <div className="[&_.absolute]:h-10 [&_.absolute]:w-10 [&_input[type=search]]:pl-10">
    <MedusaInput ref={ref} size="base" className={clx(CONTROL_HEIGHT, props.type === "password" && "pr-10", className)} {...props} />
  </div>
))
Input.displayName = "Input"

const SelectTrigger = forwardRef<ElementRef<typeof MedusaSelect.Trigger>, ComponentPropsWithoutRef<typeof MedusaSelect.Trigger>>(({ className, ...props }, ref) => (
  <MedusaSelect.Trigger ref={ref} className={clx(CONTROL_HEIGHT, className)} {...props} />
))
SelectTrigger.displayName = "Select.Trigger"

export const Select = Object.assign((props: ComponentPropsWithoutRef<typeof MedusaSelect>) => <MedusaSelect {...props} />, {
  ...MedusaSelect,
  Trigger: SelectTrigger,
})

/*
 * DropdownMenu with 40px rows (matching the controls) and a padded section
 * label; Medusa's Label ships without padding, so it sat against the menu edge.
 */
const MenuItem = forwardRef<ElementRef<typeof MedusaDropdownMenu.Item>, ComponentPropsWithoutRef<typeof MedusaDropdownMenu.Item>>(({ className, ...props }, ref) => (
  <MedusaDropdownMenu.Item ref={ref} className={clx("min-h-10 gap-x-2", className)} {...props} />
))
MenuItem.displayName = "DropdownMenu.Item"

const MenuRadioItem = forwardRef<ElementRef<typeof MedusaDropdownMenu.RadioItem>, ComponentPropsWithoutRef<typeof MedusaDropdownMenu.RadioItem>>(({ className, ...props }, ref) => (
  <MedusaDropdownMenu.RadioItem ref={ref} className={clx("min-h-10 gap-x-2", className)} {...props} />
))
MenuRadioItem.displayName = "DropdownMenu.RadioItem"

const MenuContent = forwardRef<ElementRef<typeof MedusaDropdownMenu.Content>, ComponentPropsWithoutRef<typeof MedusaDropdownMenu.Content>>(({ className, ...props }, ref) => (
  <MedusaDropdownMenu.Content ref={ref} className={clx("rounded-md", className)} {...props} />
))
MenuContent.displayName = "DropdownMenu.Content"

const MenuLabel = forwardRef<ElementRef<typeof MedusaDropdownMenu.Label>, ComponentPropsWithoutRef<typeof MedusaDropdownMenu.Label>>(({ className, ...props }, ref) => (
  <MedusaDropdownMenu.Label ref={ref} className={clx("px-2 pb-1 pt-2", className)} {...props} />
))
MenuLabel.displayName = "DropdownMenu.Label"

export const DropdownMenu = Object.assign((props: ComponentPropsWithoutRef<typeof MedusaDropdownMenu>) => <MedusaDropdownMenu {...props} />, {
  ...MedusaDropdownMenu,
  Content: MenuContent,
  Item: MenuItem,
  RadioItem: MenuRadioItem,
  Label: MenuLabel,
})
