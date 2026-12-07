/* eslint-disable @typescript-eslint/prefer-nullish-coalescing */
import { useState } from 'react'
import { Controller } from 'react-hook-form'
import { Autocomplete, Box, TextField, Typography, Button, Stack } from '@mui/material'

import { useTranslation } from 'react-i18next'

import type { Locales } from '@types'
import type { InputProps } from '@client/types'
import { formatOwner, toOwnerAnswer } from '@common/owner'

import useEmployee from '../../hooks/useEmployeeData'
import ShowMore from '../Common/ShowMore'
import LoadingProgress from '../Common/LoadingProgress'
import useLoggedInUser from '../../hooks/useLoggedInUser'

type Option = {
  username: string
  firstName: string
  lastName: string
  email: string
}

const EmployeeSelect = ({ control, question, watch }: InputProps) => {
  const [input, setInput] = useState('')
  const { data: employees = [] } = useEmployee(input)

  const { t, i18n } = useTranslation()
  const { language } = i18n

  const { user, isLoading } = useLoggedInUser()

  if (!question || isLoading || !user) {
    return null
  }

  const selection = watch ? watch()[question.id] : undefined
  const meSelected = selection?.username === user.id

  return (
    <>
      <Typography component="span">
        <ShowMore text={question.text[language as keyof Locales]} />
      </Typography>
      <Box>
        <Controller
          control={control}
          name={question.id.toString()}
          rules={{
            required: { value: true, message: t('questions:requiredText') },
          }}
          render={({ field: { onChange, value }, fieldState: { error } }) => {
            const currentValue = value || null
            return (
              <Stack direction="row" spacing={2} sx={{ width: '84.5%', alignItems: 'center' }}>
                <Box sx={{ flex: 3 }}>
                  <Autocomplete
                    disablePortal
                    id={`select-${question.id.toString()}`}
                    options={employees}
                    getOptionLabel={(option: Option | null) => formatOwner(option)}
                    noOptionsText={t('questions:startWriting')}
                    loadingText={<LoadingProgress />}
                    onChange={(e, data) => onChange(data)}
                    sx={{ width: '80%' }}
                    value={currentValue}
                    isOptionEqualToValue={(option, val) =>
                      // the compiler here is wrong, do not remove val === ''
                      (option != null && val != null && option.username === val.username) || val === null || val === ''
                    }
                    renderInput={params => (
                      <TextField
                        helperText={error ? error.message : null}
                        error={!!error}
                        {...params}
                        label={question.optionData.label ? question.optionData.label[language as keyof Locales] : ''}
                        onChange={e => setInput(e.target.value)}
                      />
                    )}
                  />
                </Box>
                <Box sx={{ flex: 1 }}>
                  <Button
                    variant="contained"
                    color="primary"
                    onClick={() =>
                      onChange(
                        toOwnerAnswer({
                          username: user.id,
                          firstName: user.firstName,
                          lastName: user.lastName,
                          email: user.email,
                        })
                      )
                    }
                    sx={{ height: '56px', visibility: meSelected ? 'hidden' : '' }}
                  >
                    {t('questions:fillerIsOwner')}
                  </Button>
                </Box>
              </Stack>
            )
          }}
        />
      </Box>
    </>
  )
}

export default EmployeeSelect
